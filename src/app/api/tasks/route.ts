import { queueRelaySync } from '@/lib/managed/relaySync';
import { NextRequest, NextResponse } from 'next/server';
import { isDealLocked, LOCKED_MESSAGE, writeAutoStatus } from '@/lib/closedLock';
import { supabaseServer } from '@/lib/supabase';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { queueDealNotification } from '@/lib/notifications';
import { isAgentUser } from '@/lib/agentPortal';
import { authorizeDeal, assertTrialForOwnWork } from '@/lib/authorize';
import { assertTrialActive, TrialExpiredError } from '@/lib/trial';
import { statusFromTasks } from '@/lib/transactionStages';
import { getVisibleTcUserIds } from '@/lib/team';
import { queueCalendarSync } from '@/lib/calendarSync';
import { emitDealEvent } from '@/lib/automation/events';

export async function GET(request: NextRequest) {
  try {
    const { user, isAdmin } = await getUserFromRequest(request);
    const transactionId = request.nextUrl.searchParams.get('transactionId');

    if (transactionId) {
      if (!isAdmin) {
        // Read access follows the same team-wide rule as /api/transactions and
        // /api/agents: a Team owner can view a teammate's checklist too. Agent
        // logins read their checklist through /api/agent/transactions/[id] instead.
        await authorizeDeal(user, isAdmin, transactionId, {
          scope: 'team',
          participants: 'full',
          deniedMessage: 'You do not have permission to view these tasks',
        });
      }

      const { data, error } = await supabaseServer
        .from('tasks')
        .select('*')
        .eq('transaction_id', transactionId)
        .order('sort_order', { ascending: true });

      if (error) throw error;
      return NextResponse.json(data);
    }

    let query = supabaseServer
      .from('tasks')
      .select('*')
      .order('sort_order', { ascending: true });

    if (!isAdmin) {
      // Same team-wide read rule as above -- an owner's "all tasks"
      // view should include their whole team's, not just their own.
      const visibleIds = await getVisibleTcUserIds(user.id);
      const { data: userAgents } = await supabaseServer
        .from('agents')
        .select('id')
        .in('tc_user_id', visibleIds);

      const agentIds = userAgents?.map((a) => a.id) || [];
      if (agentIds.length === 0) {
        return NextResponse.json([]);
      }

      const { data: userTransactions } = await supabaseServer
        .from('transactions')
        .select('id')
        .in('agent_id', agentIds);

      const transactionIds = userTransactions?.map((t) => t.id) || [];
      if (transactionIds.length === 0) {
        return NextResponse.json([]);
      }

      query = query.in('transaction_id', transactionIds);
    }

    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json(data);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error fetching tasks:', error);
    return NextResponse.json({ error: 'Failed to fetch tasks' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user, isAdmin } = await getUserFromRequest(request);
    // Agents on a deal can tick steps off too; they have no plan or trial of their own.
    const callerIsAgent = isAgentUser(user);
    if (!callerIsAgent) await assertTrialActive(user);
    const body = await request.json();
    const { taskId } = body;

    // Get current task
    const { data: task, error: getError } = await supabaseServer
      .from('tasks')
      .select('completed, transaction_id, name')
      .eq('id', taskId)
      .single();

    if (getError) throw getError;

    await authorizeDeal(user, isAdmin, task.transaction_id as string, {
      scope: 'owner',
      collaborators: true,
      deniedMessage: 'You do not have permission to update this task',
    });
    if (callerIsAgent) await assertTrialForOwnWork(user, isAdmin, task.transaction_id as string);

    // A closed deal's checklist is frozen once the 72-hour undo window has passed (lib/closedLock.ts).
    if (await isDealLocked(task.transaction_id as string)) return NextResponse.json({ error: LOCKED_MESSAGE, code: 'locked' }, { status: 409 });

    // Toggle completed
    const nowCompleted = !task.completed;
    // completed_at feeds the team's activity report (add-team-reports.sql). Before that script is run the column does not exist,
    // so fall back to the plain update rather than failing the checkbox.
    let { error: updateError } = await supabaseServer
      .from('tasks')
      .update({ completed: nowCompleted, completed_at: nowCompleted ? new Date().toISOString() : null })
      .eq('id', taskId);
    if (updateError && (updateError.code === '42703' || /completed_at/.test(updateError.message || ''))) {
      ({ error: updateError } = await supabaseServer.from('tasks').update({ completed: nowCompleted }).eq('id', taskId));
    }

    if (updateError) throw updateError;
    // Completing a step settles any pending document review on it. Best effort: the column exists once add-task-documents.sql has run.
    if (nowCompleted) await supabaseServer.from('tasks').update({ needs_review: false }).eq('id', taskId).eq('needs_review', true);

    // Auto-advance (or roll back) the transaction status to match the
    // checklist, so the two stay in sync without a manual status change.
    // Select full rows (not just `completed`) so we can hand the final
    // task list straight back to the frontend below.
    const { data: allTasks } = await supabaseServer
      .from('tasks')
      .select('*')
      .eq('transaction_id', task.transaction_id)
      .order('sort_order', { ascending: true });

    let newStatus: string | null = null;
    if (allTasks) {
      newStatus = statusFromTasks(allTasks);

      const { data: transaction } = await supabaseServer
        .from('transactions')
        .select('id, agent_id, file_number, property_address, purchase_price, status')
        .eq('id', task.transaction_id)
        .single();

      if (transaction && transaction.status !== newStatus) {
        await writeAutoStatus(transaction.id as string, newStatus as string, transaction.status as string);
        // Invoices are never generated automatically, even when the
        // checklist auto-advances a transaction to "Closed" -- the TC
        // always creates it themselves from the transaction page (see
        // dashboard/transactions/[id]/page.tsx's "Create Invoice" button).
        queueDealNotification({
          transactionId: task.transaction_id as string,
          actorUserId: user.id,
          type: 'stage_changed',
          title: `Stage moved to ${newStatus}`,
        });
        // Automation: the checklist closed the deal (same once-only key as the stage change in the deal PATCH route).
        if (newStatus === 'Closed') await emitDealEvent(transaction.id as string, 'deal_closed', {}, `deal_closed:${transaction.id}`);
      }

    }

    if (!nowCompleted) await emitDealEvent(task.transaction_id as string, 'task_reopened', { taskId, name: task.name });
    if (nowCompleted) {
      // Automation event (inert unless the `automation` flag is on).
      await emitDealEvent(task.transaction_id as string, 'step_ticked', { taskId, name: task.name });
      await emitDealEvent(task.transaction_id as string, 'task_completed', { taskId, name: task.name });
      queueDealNotification({
        transactionId: task.transaction_id as string,
        actorUserId: user.id,
        type: 'task_completed',
        title: 'Step completed',
        body: task.name as string,
        coalesce: { title: (n) => `${n} steps completed` },
      });
    }

    // A toggled task changes whether it should still have a calendar event.
    // Best-effort and after the response (no-op if nobody connected a calendar).
    queueCalendarSync(task.transaction_id as string);
    queueRelaySync(task.transaction_id as string);

    // Return the up-to-date task list too, so the frontend can update its
    // local state directly instead of re-fetching everything after a toggle.
    return NextResponse.json({ success: true, status: newStatus, tasks: allTasks || [] });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof TrialExpiredError) {
      return NextResponse.json(
        { error: error.message, code: 'trial_expired', trialEndsAt: error.trialEndsAt },
        { status: error.status }
      );
    }
    console.error('Error toggling task:', error);
    return NextResponse.json({ error: 'Failed to toggle task' }, { status: 500 });
  }
}
