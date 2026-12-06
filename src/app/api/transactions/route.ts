import { isApprovedManagedCoordinator } from '@/lib/managed/coordinatorGate';
import { applyRequiredStepsToNewFile } from '@/lib/brokerageRequiredSteps';
import { isDealLocked } from '@/lib/closedLock';
import { NextRequest, NextResponse } from 'next/server';
import { userMayAutomate } from '@/lib/automation/plan';
import { supabaseServer } from '@/lib/supabase';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { assertTrialActive, TrialExpiredError } from '@/lib/trial';
import { authorizeDeal, participantLevel } from '@/lib/authorize';
import { TRANSACTION_STAGES } from '@/lib/transactionStages';
import { cleanDealWorkflow, canonicalDealType, dealStateFor, matchChecklistRule } from '@/lib/dealWorkflow';
import { getPlanLimits } from '@/lib/plans';
import { getVisibleTcUserIds } from '@/lib/team';
import {
  BASELINE_TEMPLATE_ID,
  BASELINE_CHECKLIST_TEMPLATE,
  ChecklistTemplateStep,
  normalizeTemplateSteps,
} from '@/lib/checklistTemplates';
import { computeDueDates, NO_DUE_DATE, DueDateSpec } from '@/lib/dueDates';
import crypto from 'crypto';
import { getUserPlan } from '@/lib/privileged';
import { isFeatureOn } from '@/lib/features';
import { hasAgentRole } from '@/lib/appMetadata';
import { queueCalendarSync, removeTransactionCalendarEvents } from '@/lib/calendarSync';
import { logAudit } from '@/lib/audit';
import { queueBrokerageNewFile } from '@/lib/notifications';
import { findOpenTransactionDuplicate } from '@/lib/duplicates';
import { inviteAgentToTransaction } from '@/lib/agentInvite';
import { isStateCode, stateFromAddress } from '@/lib/usStates';

const CLOSED_STATUS = TRANSACTION_STAGES[TRANSACTION_STAGES.length - 1]; // 'Closed'

// A short, URL/email-safe token for this transaction's inbound-email
// address (deal-<token>@<inbound domain> -- see
// src/app/api/email/inbound/route.ts). 8 hex chars is plenty unique for
// something a human copy-pastes rather than memorizes; the DB-level
// UNIQUE constraint on transactions.inbound_token is what actually
// guarantees no collision, this is just picking a fresh guess each try.
function generateInboundToken(): string {
  return crypto.randomBytes(6).toString('hex');
}

export async function GET(request: NextRequest) {
  try {
    const { user, isAdmin } = await getUserFromRequest(request);

    let query = supabaseServer
      .from('transactions')
      .select('*')
      .order('created_at', { ascending: false });

    // Deals this person was added to by someone else. A paid (or in-trial)
    // participant sees them inline with their own deals; a free
    // collaborator uses the limited /agent portal instead, so gets none.
    let sharedIds: string[] = [];
    let limitedParticipant = false;

    if (!isAdmin) {
      // transactions.tc_user_id is the explicit, reassignable "who's
      // running this deal" column (see add-brokerage-org.sql) -- filtering
      // on it directly, instead of resolving through agent_id ->
      // agents.tc_user_id, is both simpler and correct once a transaction
      // can be reassigned to a TC other than whoever owns its agent
      // contact.
      const visibleIds = await getVisibleTcUserIds(user.id);
      // A coordinator whose trial ended unpaid still sees the deals they were added to (read-mostly, flagged limited);
      // a free agent login uses the /agent portal instead.
      const level = isFeatureOn('agent_workspace') ? await participantLevel(user) : null;
      // Only a coordinator account: an agent whose workspace trial ended keeps using the /agent portal for shared deals.
      limitedParticipant = level === 'limited' && !hasAgentRole(user);
      if (level === 'full' || limitedParticipant) {
        const { data: links } = await supabaseServer
          .from('transaction_agents')
          .select('transaction_id')
          .eq('agent_user_id', user.id);
        sharedIds = (links || []).map((l) => l.transaction_id as string);
      }
      if (sharedIds.length > 0) {
        query = query.or(`tc_user_id.in.(${visibleIds.join(',')}),id.in.(${sharedIds.join(',')})`);
      } else {
        query = query.in('tc_user_id', visibleIds);
      }
    }

    const { data: rawData, error } = await query;

    if (error) throw error;
    const sharedSet = new Set(sharedIds);
    // For deals owned by someone else, show who the agent is without the
    // owner's private fee terms.
    const sharedAgentIds = Array.from(new Set((rawData || [])
      .filter((t) => !isAdmin && sharedSet.has(t.id as string) && t.tc_user_id !== user.id)
      .map((t) => t.agent_id as string)));
    const sharedAgents = new Map<string, { id: string; name: string | null; brokerage: string | null; email: string | null; phone: string | null }>();
    if (sharedAgentIds.length > 0) {
      const { data: agentRows } = await supabaseServer
        .from('agents')
        .select('id, name, brokerage, email, phone')
        .in('id', sharedAgentIds);
      (agentRows || []).forEach((a) => sharedAgents.set(a.id as string, a as never));
    }
    // For a deal shared with this coordinator, their own Agents record for the agent who owns it (their fees, what they bill).
    const myProfiles = new Map<string, { id: string; name: string | null; flat_fee: number | null; commission_percent: number | null; brokerage: string | null }>();
    const sharedOwnerIds = Array.from(new Set((rawData || [])
      .filter((t) => !isAdmin && sharedSet.has(t.id as string) && t.tc_user_id !== user.id)
      .map((t) => t.tc_user_id as string)
      .filter(Boolean)));
    if (sharedOwnerIds.length > 0) {
      const visibleIds = await getVisibleTcUserIds(user.id);
      const { data: mine } = await supabaseServer.from('agents').select('id, name, email, flat_fee, commission_percent, brokerage').in('tc_user_id', visibleIds);
      for (const ownerId of sharedOwnerIds) {
        const { data: owner } = await supabaseServer.auth.admin.getUserById(ownerId);
        const ownerEmail = (owner.user?.email || '').trim().toLowerCase();
        const hit = ownerEmail ? (mine || []).find((m) => (m.email || '').trim().toLowerCase() === ownerEmail) : undefined;
        if (hit) myProfiles.set(ownerId, hit as never);
      }
    }
    const data = (rawData || []).map((t) => {
      const shared = !isAdmin && sharedSet.has(t.id as string) && t.tc_user_id !== user.id;
      // Automations belong to the account that owns the deal: not to someone it is shared with, a teammate, or an admin looking in.
      return { ...t, shared, canAutomate: !isAdmin && t.tc_user_id === user.id && userMayAutomate(user), ...(shared && limitedParticipant ? { limited: true } : {}), ...(shared ? { shared_agent: sharedAgents.get(t.agent_id as string) ?? null, tc_agent: myProfiles.get(t.tc_user_id as string) ?? null } : {}) };
    });

    if (!data || data.length === 0) {
      return NextResponse.json(data);
    }

    // Attach a lightweight due-date summary to each transaction -- the
    // earliest incomplete task's due_date, and how many incomplete tasks
    // are already overdue -- so the transactions list can flag deals that
    // need attention without the frontend having to fetch every
    // transaction's full checklist. See dashboard/transactions/page.tsx.
    const todayStr = new Date().toISOString().split('T')[0];
    const txIds = data.map((t) => t.id as string);
    const { data: openTasks } = await supabaseServer
      .from('tasks')
      .select('transaction_id, due_date')
      .in('transaction_id', txIds)
      .eq('completed', false)
      .not('due_date', 'is', null);

    const summaryByTx = new Map<string, { nextDueDate: string; overdueCount: number }>();
    (openTasks || []).forEach((t) => {
      const txId = t.transaction_id as string;
      const dueDate = t.due_date as string;
      const isOverdue = dueDate < todayStr;
      const existing = summaryByTx.get(txId);
      if (!existing) {
        summaryByTx.set(txId, { nextDueDate: dueDate, overdueCount: isOverdue ? 1 : 0 });
      } else {
        if (dueDate < existing.nextDueDate) existing.nextDueDate = dueDate;
        if (isOverdue) existing.overdueCount += 1;
      }
    });

    // Checklist progress (steps done / total) for the list's progress bars.
    // Paged because Supabase caps a single select at 1000 rows.
    const progressByTx = new Map<string, { total: number; done: number }>();
    for (let from = 0; ; from += 1000) {
      const { data: page } = await supabaseServer
        .from('tasks')
        .select('transaction_id, completed')
        .in('transaction_id', txIds)
        .order('id')
        .range(from, from + 999);
      (page || []).forEach((t) => {
        const id = t.transaction_id as string;
        const cur = progressByTx.get(id) || { total: 0, done: 0 };
        cur.total += 1;
        if (t.completed) cur.done += 1;
        progressByTx.set(id, cur);
      });
      if (!page || page.length < 1000) break;
    }

    const enriched = data.map((t) => {
      const summary = summaryByTx.get(t.id as string);
      const progress = progressByTx.get(t.id as string);
      return {
        ...t,
        next_due_date: summary?.nextDueDate ?? null,
        overdue_count: summary?.overdueCount ?? 0,
        tasks_total: progress?.total ?? 0,
        tasks_done: progress?.done ?? 0,
      };
    });

    return NextResponse.json(enriched);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error fetching transactions:', error);
    return NextResponse.json({ error: 'Failed to fetch transactions' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, isAdmin } = await getUserFromRequest(request);
    if (await isApprovedManagedCoordinator(user.id)) throw new AuthError('On RelayManaged, coordinators receive files. Run your own deals on relaytc.com.', 403);
    await assertTrialActive(user);
    const body = await request.json();
    const { agentId, fileNumber, propertyAddress, purchasePrice, templateId, acceptanceDate, closingDate, allowDuplicate, fromListingId, propertyState, dealType: rawDealType } = body;

    if (!isAdmin) {
      const { data: agent } = await supabaseServer
        .from('agents')
        .select('id, tc_user_id')
        .eq('id', agentId)
        .single();

      const visibleIds = await getVisibleTcUserIds(user.id);
      if (!agent || !visibleIds.includes(agent.tc_user_id)) {
        return NextResponse.json({ error: 'Agent not found or does not belong to you' }, { status: 403 });
      }
    }

    // The same property (or file number) already open? Stop here unless the coordinator confirmed it is intended
    // (a double click, or starting the same deal twice, is the usual cause).
    if (allowDuplicate !== true) {
      const visibleForCheck = await getVisibleTcUserIds(user.id);
      const dup = await findOpenTransactionDuplicate(visibleForCheck, typeof propertyAddress === 'string' ? propertyAddress : null, typeof fileNumber === 'string' ? fileNumber : null);
      if (dup) {
        return NextResponse.json(
          {
            error: dup.by === 'file_number' ? `Another open transaction already uses file number ${fileNumber}.` : `There is already an open transaction for ${dup.label}.`,
            code: 'duplicate_transaction',
            existing: { id: dup.id, label: dup.label },
          },
          { status: 409 }
        );
      }
    }

    // Plan-gated: kept generic (maxActiveTransactions can be null) even
    // though no current plan actually caps transactions -- Starter's only
    // real limit these days is agent profiles. This block is a no-op
    // until/unless a future plan reintroduces a transaction cap.
    const { maxActiveTransactions } = getPlanLimits(getUserPlan(user));
    if (maxActiveTransactions !== null) {
      const { count, error: countError } = await supabaseServer
        .from('transactions')
        .select('id', { count: 'exact', head: true })
        .eq('tc_user_id', user.id)
        .neq('status', CLOSED_STATUS);

      if (countError) throw countError;

      if ((count || 0) >= maxActiveTransactions) {
        return NextResponse.json(
          {
            error: `Your plan allows up to ${maxActiveTransactions} active transactions. Close out an existing deal or upgrade to add more.`,
            code: 'plan_limit_reached',
          },
          { status: 403 }
        );
      }
    }

    // Resolve the chosen checklist template (the baseline by default)
    // BEFORE creating the transaction row, so a bad/locked template
    // request fails clean instead of leaving an orphaned transaction with
    // no tasks. checklist_template_name is snapshotted onto the
    // transaction itself (display only) so it keeps showing correctly
    // even if the template is later renamed or deleted.
    let templateSteps: ChecklistTemplateStep[] = BASELINE_CHECKLIST_TEMPLATE.steps;
    let templateName: string = BASELINE_CHECKLIST_TEMPLATE.name;

    // The deal's type and state. When no checklist was chosen, the owner's own rules (Settings > Workflow) pick one:
    // "Short Sale in TX uses my Short Sale TX checklist". An explicit choice always wins.
    const workflow = cleanDealWorkflow((user.user_metadata as Record<string, unknown> | undefined)?.deal_workflow);
    const dealType = canonicalDealType(rawDealType, workflow.customTypes);
    const earlyState = dealStateFor(propertyState, propertyAddress);
    let effectiveTemplateId: string | undefined = typeof templateId === 'string' && templateId ? templateId : undefined;
    if (!effectiveTemplateId && getPlanLimits(getUserPlan(user)).customChecklists) {
      effectiveTemplateId = matchChecklistRule(workflow.rules, { dealType, state: earlyState })?.templateId;
    }

    if (effectiveTemplateId && effectiveTemplateId !== BASELINE_TEMPLATE_ID) {
      const { customChecklists } = getPlanLimits(getUserPlan(user));
      if (!customChecklists) {
        return NextResponse.json(
          { error: 'Custom checklist templates are a Pro and Team plan feature.', code: 'plan_feature_locked' },
          { status: 403 }
        );
      }

      // A custom template must belong to someone whose data this user can
      // see (themselves, or their whole team if they're a Team owner) --
      // same visibility rule as agents/transactions.
      const visibleIds = await getVisibleTcUserIds(user.id);
      const { data: template } = await supabaseServer
        .from('checklist_templates')
        .select('name, steps, tc_user_id')
        .eq('id', effectiveTemplateId)
        .single();

      if ((!template || !visibleIds.includes(template.tc_user_id)) && templateId) {
        return NextResponse.json({ error: 'Checklist template not found' }, { status: 400 });
      }

      // A rule pointing at a checklist that was deleted falls back to the baseline instead of blocking the deal.
      const steps = template && visibleIds.includes(template.tc_user_id) ? normalizeTemplateSteps(template.steps) : [];
      if (template && steps.length > 0) {
        templateSteps = steps;
        templateName = template.name;
      }
    }

    // Create transaction. Retries a handful of times on an inbound_token
    // collision (astronomically unlikely with 32 bits of randomness, but
    // the UNIQUE constraint is what actually guarantees safety, not the
    // odds -- see add-email-ingestion.sql) rather than ever reusing one.
    // The deal's state decides which templates are suggested. Taken from the form when given, otherwise guessed from the
    // address; stored only when the templates feature is on (the column comes with add-templates-automation.sql).
    const dealState = earlyState;
    const stateField = isFeatureOn('templates') && dealState ? { property_state: dealState } : {};
    let transaction: ({ id: string; agent_id: string } & Record<string, unknown>) | null = null;
    let txError: { code?: string; message?: string } | null = null;
    let withDealType = !!dealType;
    for (let attempt = 0; attempt < 6 && !transaction; attempt++) {
      const result = await supabaseServer
        .from('transactions')
        .insert({
          ...(withDealType ? { deal_type: dealType } : {}),
          agent_id: agentId,
          tc_user_id: user.id,
          file_number: fileNumber,
          property_address: propertyAddress,
          purchase_price: purchasePrice,
          status: 'Contract Pending',
          checklist_template_name: templateName,
          acceptance_date: acceptanceDate || null,
          closing_date: closingDate || null,
          inbound_token: generateInboundToken(),
          ...stateField,
        })
        .select()
        .single();

      if (!result.error) {
        transaction = result.data;
        txError = null;
        break;
      }

      txError = result.error;
      // The deal_type column comes with add-deal-types.sql; until it is run, create the deal without it.
      if (withDealType && (result.error.code === '42703' || result.error.code === 'PGRST204' || /deal_type/i.test(result.error.message || ''))) {
        withDealType = false;
        txError = null;
        continue;
      }
      // 23505 = unique_violation. Only worth retrying if it's specifically
      // the token column -- any other constraint failing means retrying
      // with a new random token would just fail the same way again.
      if (result.error.code !== '23505' || !/inbound_token/i.test(result.error.message || '')) {
        break;
      }
    }

    if (!transaction) throw txError || new Error('Failed to create transaction');

    // Resolve each step's due-date spec from this TC's own due-date
    // workflow (set up during onboarding, editable anytime in Settings --
    // see /api/auth/me) rather than assuming one. A TC can turn the whole
    // thing off, in which case every step gets no due date at all
    // regardless of template. Otherwise, a Baseline-named step uses this
    // TC's own configured rule for that name; any other (custom-template)
    // step falls back to whatever due-date rule the template itself
    // carries -- unchanged from how custom templates already worked.
    const workflowEnabled = user.user_metadata?.due_date_workflow_enabled === true;
    const rawWorkflowSteps = user.user_metadata?.due_date_workflow_steps;
    const workflowStepsByName = new Map<string, DueDateSpec>(
      (Array.isArray(rawWorkflowSteps) ? normalizeTemplateSteps(rawWorkflowSteps) : BASELINE_CHECKLIST_TEMPLATE.steps).map(
        (s) => [s.name, s.dueDate ?? { ...NO_DUE_DATE }]
      )
    );

    const resolvedSteps = templateSteps.map((step) => {
      if (!workflowEnabled) return { name: step.name, dueDate: { ...NO_DUE_DATE } };
      const dueDate = workflowStepsByName.get(step.name) ?? step.dueDate ?? { ...NO_DUE_DATE };
      return { name: step.name, dueDate };
    });

    // Auto-create tasks from the resolved template, with an explicit
    // sort_order so the checklist <-> status sync always reads them back
    // in the right order (created_at alone isn't reliable — a bulk insert
    // can tie timestamps). due_date is a computed snapshot from the
    // acceptance/closing dates just saved above -- see computeDueDates in
    // lib/dueDates.ts. It comes back all-null when no acceptance date was
    // given yet, or when a step has no due date at all -- both are
    // harmless no-ops here. due_date_spec is itself snapshotted onto each
    // task (rather than only its computed due_date) so that a later
    // acceptance/closing date edit can recompute this task's due date
    // without needing the template again -- see the PATCH handler in
    // transactions/[id]/route.ts. due_days_after_acceptance is also kept
    // in sync for backward compatibility with any older code path still
    // reading that column directly.
    const dueDates = computeDueDates(resolvedSteps, acceptanceDate || null, closingDate || null);
    const tasks = resolvedSteps.map((step, index) => ({
      transaction_id: transaction.id,
      name: step.name,
      completed: false,
      sort_order: index,
      due_date: dueDates[index],
      due_date_spec: step.dueDate,
      due_days_after_acceptance: step.dueDate.mode === 'after_acceptance' ? step.dueDate.days ?? null : null,
    }));

    const { error: tasksError } = await supabaseServer
      .from('tasks')
      .insert(tasks)
      .select();

    if (tasksError) throw tasksError;
    // A brokerage's required steps are added to its agents' new deals (a no-op for everyone else).
    await applyRequiredStepsToNewFile('transaction', transaction.id, user.id, acceptanceDate || null);

    // Put the new checklist's due dates on a connected calendar (after the
    // response; a no-op if the TC hasn't connected one).
    queueCalendarSync(transaction.id);

    await logAudit(request, user, 'transaction.create', { entityType: 'transaction', entityId: transaction.id });
    queueBrokerageNewFile({ kind: 'deal', id: transaction.id, agentUserId: user.id, address: typeof propertyAddress === 'string' ? propertyAddress : null, actorUserId: user.id });

    // The agent gets a portal invite only when the coordinator ticks it (inviteAgent: true); access is otherwise chosen per agent on the Agents page. It never
    // blocks or undoes the deal; the outcome comes back so the screen can say what happened.
    // A deal converted from this agent's own listing says so in the email.
    let fromListing = false;
    if (typeof fromListingId === 'string' && fromListingId) {
      const { data: src } = await supabaseServer.from('listings').select('tc_user_id, agent_id').eq('id', fromListingId).maybeSingle();
      const visibleForListing = await getVisibleTcUserIds(user.id);
      fromListing = Boolean(src && src.agent_id === transaction.agent_id && (isAdmin || visibleForListing.includes(src.tc_user_id as string)));
    }
    const agentInvite = body.inviteAgent !== true ? 'skipped' : await inviteAgentToTransaction({ transaction, user, appUrl: request.nextUrl.origin, fromListing });
    return NextResponse.json({ ...transaction, agentInvite }, { status: 201 });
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
    console.error('Error creating transaction:', error);
    return NextResponse.json({ error: 'Failed to create transaction' }, { status: 500 });
  }
}
export async function DELETE(request: NextRequest) {
  try {
    const { user, isAdmin } = await getUserFromRequest(request);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Transaction ID is required' }, { status: 400 });
    }

    const { data: transaction, error: fetchError } = await supabaseServer
      .from('transactions')
      .select('id, agent_id')
      .eq('id', id)
      .single();

    if (fetchError || !transaction) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }

    await authorizeDeal(user, isAdmin, id, {
      scope: 'owner',
      collaborators: false,
      deniedMessage: 'You do not have permission to delete this transaction',
    });

    if (await isDealLocked(id)) return NextResponse.json({ error: 'This deal is closed and locked, so it cannot be deleted. Reopen it first, with a reason.', code: 'locked' }, { status: 409 });

    // Clean up everything tied to this transaction before removing it:
    // uploaded documents (storage files + rows), tasks, and any
    // auto-generated invoice. There are no FK constraints in this schema, so
    // this has to be done manually to avoid leaving orphaned rows/files.
    const { data: docs } = await supabaseServer
      .from('documents')
      .select('storage_path')
      .eq('transaction_id', id);

    const storagePaths = (docs || []).map((d) => d.storage_path).filter(Boolean);
    if (storagePaths.length > 0) {
      const { error: storageError } = await supabaseServer.storage
        .from('transaction-documents')
        .remove(storagePaths);
      if (storageError) {
        console.warn('Warning: failed to remove some document files from storage', storageError);
      }
    }

    // Take this deal's events off connected calendars before its rows disappear.
    await removeTransactionCalendarEvents(id);

    await supabaseServer.from('documents').delete().eq('transaction_id', id);
    await supabaseServer.from('tasks').delete().eq('transaction_id', id);
    await supabaseServer.from('invoices').delete().eq('transaction_id', id);

    const { error: deleteError } = await supabaseServer
      .from('transactions')
      .delete()
      .eq('id', id);

    if (deleteError) throw deleteError;

    await logAudit(request, user, 'transaction.delete', { entityType: 'transaction', entityId: id });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error deleting transaction:', error);
    return NextResponse.json({ error: 'Failed to delete transaction' }, { status: 500 });
  }
}
