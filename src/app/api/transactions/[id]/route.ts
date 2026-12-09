import { queueRelaySync } from '@/lib/managed/relaySync';
import { notifyDealClosed } from '@/lib/dealClosed';
import { announceDealClosed } from '@/lib/dealClosedAnnounce';
import { NextRequest, NextResponse } from 'next/server';
import { isFullParticipant } from '@/lib/authorize';
import { supabaseServer } from '@/lib/supabase';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { assertTrialActive, TrialExpiredError } from '@/lib/trial';
import { syncTasksToStatus } from '@/lib/closeTransaction';
import { computeDueDates, normalizeDueDateSpec, dueDaysToSpec } from '@/lib/dueDates';
import { getVisibleTcUserIds, getTeamForUser } from '@/lib/team';
import { queueCalendarSync } from '@/lib/calendarSync';
import { isFeatureOn } from '@/lib/features';
import { evaluateTemplateRulesQuietly } from '@/lib/templateRules';
import { cleanDealType } from '@/lib/dealWorkflow';
import { isStateCode } from '@/lib/usStates';
import { brokerageOn, brokerageOwnersForDeal } from '@/lib/oversight';
import { notifyDeal } from '@/lib/notifications';
import { emitDealEvent } from '@/lib/automation/events';
import { recomputeTaskDueDates } from '@/lib/dealActions';
import { closeLockState, isMissingClosedAt, LOCKED_MESSAGE, REOPEN_REASON_MIN } from '@/lib/closedLock';
import { logAudit } from '@/lib/audit';
import { isCollaboratorOnly } from '@/lib/agentPortal';
export async function PATCH(request: NextRequest) {
  try {
    const { user, isAdmin } = await getUserFromRequest(request);
    await assertTrialActive(user);
    const { searchParams } = new URL(request.url);
    const transactionId = searchParams.get('id');
    const body = await request.json();
    const { status, acceptanceDate, closingDate, propertyState, reopenReason, dealType } = body;

    if (!transactionId) {
      return NextResponse.json({ error: 'Transaction ID is required' }, { status: 400 });
    }

    if (!isAdmin) {
      const { data: existingTx } = await supabaseServer
        .from('transactions')
        .select('tc_user_id')
        .eq('id', transactionId)
        .single();

      if (existingTx) {
        // The transaction's own assigned TC can always edit it. A team
        // owner (the brokerage admin) can additionally edit any
        // transaction belonging to their team, but a regular teammate still
        // can't touch someone else's deal. A brokerage owner with an agent's
        // deal in their read-only view is NOT on this list: only the agent
        // (and whoever they added to the deal) can change it.
        const membership = await getTeamForUser(user.id);
        const isOwnerOfVisibleTeam = membership?.role === 'owner';
        const visibleIds = isOwnerOfVisibleTeam ? await getVisibleTcUserIds(user.id) : [user.id];
        const allowed = visibleIds.includes(existingTx.tc_user_id) || (await isFullParticipant(user.id, transactionId));

        if (!allowed) {
          return NextResponse.json({ error: 'You do not have permission to update this transaction' }, { status: 403 });
        }
      }
    }

    // This route handles two independent kinds of edits, either alone or
    // together in one request: a status change, and/or an edit to the
    // acceptance/closing anchor dates (see lib/dueDates.ts). Only the
    // fields actually present in the body get written.
    const updateFields: Record<string, unknown> = { updated_at: new Date().toISOString() };

    // Closed-deal lock (lib/closedLock.ts): after the 72-hour grace period the file is read-only. Moving it off Closed (reopening)
    // needs a written reason and is logged; key dates stay frozen until then.
    let reopening = false;
    if (status !== undefined || acceptanceDate !== undefined || closingDate !== undefined || dealType !== undefined) {
      const { data: lockRow, error: lockErr } = await supabaseServer.from('transactions').select('status, closed_at').eq('id', transactionId).maybeSingle();
      const lock = lockErr ? { state: 'open' as const } : closeLockState(lockRow?.status as string, lockRow?.closed_at as string | null);
      if (lock.state === 'locked') {
        const wantsOff = status !== undefined && status !== 'Closed';
        const touchesDates = acceptanceDate !== undefined || closingDate !== undefined;
        if (touchesDates && !wantsOff) {
          return NextResponse.json({ error: LOCKED_MESSAGE, code: 'locked' }, { status: 409 });
        }
        if (wantsOff) {
          if (isCollaboratorOnly(user)) return NextResponse.json({ error: 'Only the coordinator can reopen a closed deal.', code: 'locked' }, { status: 403 });
          const reason = typeof reopenReason === 'string' ? reopenReason.trim() : '';
          if (reason.length < REOPEN_REASON_MIN) {
            return NextResponse.json({ error: 'This deal is closed and locked. Give a reason to reopen it.', code: 'reopen_reason_required' }, { status: 409 });
          }
          reopening = true;
        }
      }
    }
    if (status !== undefined) {
      updateFields.status = status;
      // Closed starts the 72-hour grace clock once; any other stage clears it.
      if (status === 'Closed') {
        // Only a real move into Closed starts the clock; a deal already Closed before this shipped has no closed_at and stays unlocked.
        const { data: cur } = await supabaseServer.from('transactions').select('status').eq('id', transactionId).maybeSingle();
        if (!cur || cur.status !== 'Closed') updateFields.closed_at = new Date().toISOString();
      } else {
        updateFields.closed_at = null;
      }
    }
    if (acceptanceDate !== undefined) updateFields.acceptance_date = acceptanceDate || null;
    if (closingDate !== undefined) updateFields.closing_date = closingDate || null;
    if (dealType !== undefined) updateFields.deal_type = cleanDealType(dealType);
    if (propertyState !== undefined && isFeatureOn('templates')) {
      if (propertyState !== null && propertyState !== '' && !isStateCode(propertyState)) {
        return NextResponse.json({ error: 'That is not a US state code' }, { status: 400 });
      }
      updateFields.property_state = propertyState || null;
    }

    // Whether this request actually changes the stage (and is the one that closes the deal), so the brokerage is told once and
    // saving the same stage again is silent.
    let stageChanged = status !== undefined;
    let closingNow = false;
    // Automation (flag off = nothing happens): remember the stage before this save so a close is recorded once.
    let wasClosedBefore = false;
    if (status !== undefined && isFeatureOn('automation')) {
      const { data: prev } = await supabaseServer.from('transactions').select('status').eq('id', transactionId).maybeSingle();
      wasClosedBefore = prev?.status === 'Closed';
    }
    if (status !== undefined && brokerageOn()) {
      const { data: before } = await supabaseServer.from('transactions').select('status').eq('id', transactionId).maybeSingle();
      stageChanged = !before || before.status !== status;
      closingNow = status === 'Closed' && stageChanged;
    }

    let { data: transaction, error: updateError } = await supabaseServer
      .from('transactions')
      .update(updateFields)
      .eq('id', transactionId)
      .select()
      .single();

    // closed_at exists only once add-closed-lock.sql has run; until then saving works exactly as before.
    if (updateError && isMissingClosedAt(updateError) && 'closed_at' in updateFields) {
      const { closed_at: _omit, ...withoutClosedAt } = updateFields; // eslint-disable-line @typescript-eslint/no-unused-vars
      ({ data: transaction, error: updateError } = await supabaseServer.from('transactions').update(withoutClosedAt).eq('id', transactionId).select().single());
    }

    // deal_type exists only once add-deal-types.sql has run; until then the rest of the save still goes through.
    if (updateError && 'deal_type' in updateFields && (updateError.code === '42703' || updateError.code === 'PGRST204' || /deal_type/i.test(updateError.message || ''))) {
      const { deal_type: _dt, ...withoutType } = updateFields; // eslint-disable-line @typescript-eslint/no-unused-vars
      ({ data: transaction, error: updateError } = await supabaseServer.from('transactions').update(withoutType).eq('id', transactionId).select().single());
    }

    if (updateError) throw updateError;
    if (reopening) {
      await logAudit(request, user, 'transaction.reopen', { entityType: 'transaction', entityId: transactionId, metadata: { to: status, reason: String(reopenReason).trim().slice(0, 500) } });
    }

    // A deal that just closed, or whose dates moved, may have template drafts coming due (drafts only, nothing is sent).
    if (isFeatureOn('templates') && (status !== undefined || acceptanceDate !== undefined || closingDate !== undefined) && transaction.tc_user_id) {
      await evaluateTemplateRulesQuietly(transaction.tc_user_id as string, transactionId);
    }

    // Hand back whichever rows changed so the frontend can update state
    // directly instead of re-fetching everything. Both branches can run
    // in the same request; the later one wins if both touch a task.
    let responseTasks: any[] | null = null; // eslint-disable-line @typescript-eslint/no-explicit-any -- rows from two different supabase selects, reshaped identically at each call site

    if (status !== undefined) {
      // Keep the checklist in sync with the manually-set status: check
      // off (or reopen) tasks so the two never drift apart.
      //
      // Invoices are never generated automatically on close, on any plan
      // -- the TC always clicks "Create Invoice" themselves from the
      // transaction page once a deal is Closed (see
      // dashboard/transactions/[id]/page.tsx).
      responseTasks = await syncTasksToStatus(transactionId, status);
    }

    if (acceptanceDate !== undefined || closingDate !== undefined) {
      // Either anchor date changed -- rewrite the computed due_date snapshot on every task for this transaction (shared with the
      // assistant: src/lib/dealActions.ts). A custom checklist or a missing acceptance date makes this a harmless no-op write.
      const updatedTasks = await recomputeTaskDueDates(transactionId, transaction.acceptance_date, transaction.closing_date);
      if (updatedTasks) responseTasks = updatedTasks;
    }

    // Brokerage oversight: when the agent changes the stage or dates of a deal their brokerage oversees, the owner hears. Deals outside a brokerage are unchanged.
    if (brokerageOn() && (status !== undefined || acceptanceDate !== undefined || closingDate !== undefined)) {
      if ((await brokerageOwnersForDeal(transactionId)).length > 0) {
        // (A close gets its own, more useful notification below.)
        if (status !== undefined && stageChanged && !closingNow) await notifyDeal({ transactionId, actorUserId: user.id, type: 'stage_changed', title: `Stage moved to ${status}` });
        if (acceptanceDate !== undefined || closingDate !== undefined) await notifyDeal({ transactionId, actorUserId: user.id, type: 'date_changed', title: 'Key dates changed' });
      }
    }

    // Automation events (inert unless the `automation` flag is on; never fail this request).
    if (status === 'Closed' && !wasClosedBefore) await emitDealEvent(transactionId, 'deal_closed', {}, `deal_closed:${transactionId}`);
    if (acceptanceDate !== undefined || closingDate !== undefined) {
      await emitDealEvent(transactionId, 'date_changed', { acceptanceDate: transaction.acceptance_date ?? null, closingDate: transaction.closing_date ?? null }, `date_changed:${transactionId}:${transaction.acceptance_date ?? ''}:${transaction.closing_date ?? ''}`);
    }
    if (closingNow) await notifyDealClosed(transactionId, user.id);
    if (closingNow) await announceDealClosed(transactionId, user, request.nextUrl.origin);

    // Status or date changes can add, move, or remove calendar events
    // (no-op if nobody on the deal has connected a calendar).
    queueCalendarSync(transactionId);
    queueRelaySync(transactionId);

    return NextResponse.json({ ...transaction, tasks: responseTasks ?? undefined });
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
    console.error('Error updating transaction:', error);
    return NextResponse.json({ error: 'Failed to update transaction' }, { status: 500 });
  }
}
