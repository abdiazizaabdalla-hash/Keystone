import { NextRequest, NextResponse } from 'next/server';
import { userMayAutomate } from '@/lib/automation/plan';
import { supabaseServer } from '@/lib/supabase';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { isCollaboratorOnly } from '@/lib/agentPortal';
import { getEntitlements } from '@/lib/entitlements';
import { hasBrokerageAccess, isBrokerageReadOnly } from '@/lib/brokerageAccessMeta';
import { assertAgentHas } from '@/lib/agentGates';
import { activeLinkForAgent, brokerageOn } from '@/lib/oversight';
import { mergeUserMetadata } from '@/lib/userMetadata';
import { DEFAULT_PLAN, getPlan } from '@/lib/plans';
import { getUserPlan, isPlatformAdmin } from '@/lib/privileged';
import { getStripeCustomerByUserId } from '@/lib/stripeCustomers';
import { getTrialStatus } from '@/lib/trial';
import { compStatus } from '@/lib/compPeriod';
import { needsOnboarding } from '@/lib/onboarding';
import { isManagedBrand } from '@/lib/brand';
import { getAccountType, getCoordinationMode } from '@/lib/accountType';
import { normalizeDueDateSpec } from '@/lib/dueDates';
import { BASELINE_CHECKLIST_TEMPLATE, normalizeTemplateSteps } from '@/lib/checklistTemplates';
import { TASK_TEMPLATE } from '@/lib/transactionStages';

const DEFAULT_FLAT_FEE = 400;
const DEFAULT_PERCENT_FEE = 0;
const DEFAULT_INVOICE_DUE_DAYS = 30;

function shapeUser(user: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown> | null;
  app_metadata?: Record<string, unknown> | null;
}) {
  const meta = user.user_metadata || {};
  return {
    id: user.id,
    email: user.email,
    is_admin: isPlatformAdmin(user),
    plan: getUserPlan(user) || DEFAULT_PLAN,
    fullName: typeof meta.full_name === 'string' ? meta.full_name : '',
    accountType: getAccountType(user.app_metadata),
    // True for an agent the admin has given a workspace (and only while the feature is switched on).
    agentWorkspace: getEntitlements(user).kind === 'agent_workspace',
    agentLevel: getEntitlements(user).agentLevel,
    // Automation is part of Pro and Team (see lib/automation/plan.ts); the screens hide it for everyone else.
    automationAllowed: userMayAutomate(user),
    readOnly: isBrokerageReadOnly(user),
    coordinationMode: getCoordinationMode(meta),
    defaultFlatFee:
      typeof meta.default_flat_fee === 'number' ? meta.default_flat_fee : DEFAULT_FLAT_FEE,
    // The listing fee that pre-fills each new agent; null when the coordinator has not set one.
    defaultListingFee: typeof meta.default_listing_fee === 'number' ? meta.default_listing_fee : null,
    defaultPercentFee:
      typeof meta.default_percent_fee === 'number' ? meta.default_percent_fee : DEFAULT_PERCENT_FEE,
    invoiceDueDays:
      typeof meta.invoice_due_days === 'number' ? meta.invoice_due_days : DEFAULT_INVOICE_DUE_DAYS,
    // How this TC gets paid by agents: 'stripe' (Stripe Connect, see
    // /api/stripe/connect/*), 'manual' (Zelle/Venmo/PayPal/etc, handled
    // entirely outside Relay), or null if they haven't chosen yet
    // (prompted during onboarding, changeable later in Settings).
    paymentPreference:
      meta.payment_preference === 'stripe' || meta.payment_preference === 'manual'
        ? meta.payment_preference
        : null,
    // Whether new transactions get auto-calculated checklist due dates at
    // all -- opt-in, off by default: if a TC never sets this up (in
    // onboarding or Settings), the safe assumption is no due date preset
    // rather than one silently applied. Turning it on surfaces the
    // suggested per-step defaults below to edit or accept as-is.
    dueDateWorkflowEnabled: meta.due_date_workflow_enabled === true,
    // This TC's own due-date rule for each Baseline step, chosen during
    // onboarding or Settings rather than a single global default applying
    // to everyone. Falls back to the suggested defaults (see
    // BASELINE_CHECKLIST_TEMPLATE in lib/checklistTemplates.ts) until the
    // TC customizes it.
    dueDateWorkflowSteps: Array.isArray(meta.due_date_workflow_steps)
      ? normalizeTemplateSteps(meta.due_date_workflow_steps)
      : BASELINE_CHECKLIST_TEMPLATE.steps,
  };
}

export async function GET(request: NextRequest) {
  try {
    const { user } = await getUserFromRequest(request);

    // An agent-portal account is just a Supabase Auth user tagged
    // role: 'agent' (see lib/agentPortal.ts) -- it has no agents-table
    // rows, no plan, and should never be shaped as a TC or run through
    // needsOnboarding below (which would always say "yes, onboard them"
    // for an account that will never have agents of its own). This route
    // is only ever called from the TC DashboardLayout, but an agent's
    // session token can end up calling it anyway (e.g. a stale/Shared
    // auth_token) -- returning this early and distinctly lets the caller
    // redirect to /agent instead of silently routing them into the TC
    // onboarding wizard.
    if (isCollaboratorOnly(user)) {
      const meta = user.user_metadata || {};
      return NextResponse.json({
        isAgent: true,
        email: user.email,
        fullName: typeof meta.full_name === 'string' ? meta.full_name : '',
      });
    }

    const shaped = shapeUser(user);

    // An agent who belongs to a brokerage sees no plan of their own, whether the brokerage gave them the workspace or the
    // admin did: there is one kind of agent inside a brokerage, and only the broker sees the plan.
    let inBrokerage = false;
    if (brokerageOn() && (shaped.accountType === 'agent' || shaped.agentWorkspace)) {
      try {
        inBrokerage = (await activeLinkForAgent(user.id)) !== null;
      } catch {
        inBrokerage = false;
      }
    }

    // Lightweight trial info for the dashboard-wide banner (see
    // DashboardLayout) -- null whenever it doesn't apply: not on Starter,
    // grandfathered in, or already paying for Starter post-trial. Mirrors
    // the same "already paying" check assertTrialActive uses server-side,
    // and the fuller version account/summary exposes for the Account page.
    let trial: Record<string, unknown> | null = null;
    // True for a Starter account that has paid, so the sidebar stops showing "Free plan / Upgrade".
    let starterPaid = false;
    // A paid plan an admin gave for free until a date: show the same banner, with that plan's price, until they pay.
    if (shaped.plan !== 'starter' && !hasBrokerageAccess(user) && !inBrokerage) {
      const comp = compStatus(user.app_metadata as Record<string, unknown> | null);
      if (comp.applies) {
        const billing = await getStripeCustomerByUserId(user.id);
        const paying =
          billing?.plan === shaped.plan &&
          !!billing.stripe_subscription_id &&
          ['active', 'trialing'].includes(billing.subscription_status || '');
        if (!paying) {
          const plan = getPlan(shaped.plan);
          trial = {
            applies: true,
            trialEndsAt: comp.endsAt ? comp.endsAt.toISOString() : null,
            expired: comp.expired,
            endedBy: 'time',
            daysLeft: comp.daysLeft,
            plan: shaped.plan,
            planName: plan.name,
            price: plan.price,
          };
        }
      }
    }
    if (shaped.plan === 'starter' && !hasBrokerageAccess(user) && !inBrokerage) {
      const billing = await getStripeCustomerByUserId(user.id);
      const hasActivePaidStarter =
        billing?.plan === 'starter' &&
        !!billing.stripe_subscription_id &&
        ['active', 'trialing'].includes(billing.subscription_status || '');
      starterPaid = hasActivePaidStarter;
      if (!hasActivePaidStarter) {
        const status = await getTrialStatus(user.id, user.created_at, user.app_metadata as Record<string, unknown> | null);
        trial = {
          applies: status.applies,
          trialEndsAt: status.trialEndsAt ? status.trialEndsAt.toISOString() : null,
          expired: status.expired,
          endedBy: status.endedBy,
          daysLeft:
            status.applies && status.trialEndsAt
              ? Math.max(0, Math.ceil((status.trialEndsAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
              : null,
        };
      }
    }

    // Whether DashboardLayout should bounce this sign-in to /onboarding
    // instead of rendering the dashboard -- see lib/onboarding.ts for why
    // this is safe to check on every account, not just new ones.
    const needsOnboardingFlow = isManagedBrand ? false : await needsOnboarding(user.id, user.user_metadata, isPlatformAdmin(user));

    // Two separate tours: one for the first transaction, one for the first listing. Each shows
    // until it is finished or skipped, and never to someone who already has that kind of record.
    const guides = { transaction: false, listing: false };
    if (!needsOnboardingFlow && !isPlatformAdmin(user)) {
      const doneTx = user.user_metadata?.first_run_guide_done === true;
      const doneLs = user.user_metadata?.first_run_listing_guide_done === true;
      if (!doneTx || !doneLs) {
        const [{ data: tx }, { data: ls }] = await Promise.all([
          supabaseServer.from('transactions').select('id').eq('tc_user_id', user.id).limit(1),
          supabaseServer.from('listings').select('id').eq('tc_user_id', user.id).limit(1),
        ]);
        guides.transaction = !doneTx && !(tx && tx.length > 0);
        guides.listing = !doneLs && !(ls && ls.length > 0);
      }
    }

    // First-visit page hints (Contacts, Invoices): shown once per account, and only to fairly new accounts
    // so long-time users aren't pointed at things they already know.
    const seenHints = Array.isArray(user.user_metadata?.seen_hints)
      ? (user.user_metadata.seen_hints as unknown[]).filter((h): h is string => typeof h === 'string')
      : [];
    const hintsEligible = Date.now() - new Date(user.created_at).getTime() < 30 * 24 * 60 * 60 * 1000;

    return NextResponse.json({ ...shaped, starterPaid, inBrokerage, trial, needsOnboarding: needsOnboardingFlow, firstRunGuides: guides, seenHints, hintsEligible });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error getting user:', error);
    return NextResponse.json({ error: 'Failed to get user' }, { status: 500 });
  }
}

// Lets a signed-in user update account-level preferences: their display
// name, default values used to pre-fill new agent forms, and their
// payment-method instructions shown on invoices they send.
//
// NOTE: `plan` is intentionally NOT editable here. Upgrading to Pro/Team
// now goes through Stripe Checkout (/api/stripe/checkout), and the plan is
// only ever granted once Stripe confirms payment via the webhook. Letting
// this route accept a `plan` field would let anyone grant themselves a
// paid plan for free by calling the API directly. Downgrading happens by
// cancelling in the Stripe billing portal (/api/stripe/portal), which
// drops them back to Starter via the same webhook.
//
// Just as important: this route only ever builds the *changes* the caller
// actually asked for, never a full metadata object built by spreading
// `user.user_metadata` from earlier in the request. That snapshot can
// already be stale by the time this handler runs -- most notably right
// after a Stripe Checkout, when the webhook is racing to write
// `plan: 'pro'` at the same moment the onboarding wizard is calling this
// route repeatedly for unrelated fields (full name, fee defaults, etc.).
// Building only the changed fields and merging them via
// mergeUserMetadata's fresh, right-before-the-write read (see
// lib/userMetadata.ts) is what stops one of those onboarding PATCHes from
// silently reverting a plan the customer just paid for. See that file for
// the full story -- this is the bug that caused exactly that.
export async function PATCH(request: NextRequest) {
  try {
    const { user } = await getUserFromRequest(request);

    const body = await request.json();
    const {
      defaultFlatFee,
      defaultListingFee,
      defaultPercentFee,
      invoiceDueDays,
      fullName,
      paymentPreference,
      dueDateWorkflowEnabled,
      dueDateWorkflowSteps,
      onboardingCompleted,
      firstRunGuideDone,
      firstRunListingGuideDone,
      seenHint,
      password,
    } = body;

    // Due-date workflows act on their own (automatic reminders), so they are not part of a brokerage-provided workspace.
    if (dueDateWorkflowEnabled !== undefined || dueDateWorkflowSteps !== undefined) assertAgentHas(user, 'automation');

    // Password changes go straight through the admin API on this same
    // user id -- not mergeUserMetadata below, which only ever touches
    // user_metadata, never auth credentials. Applied first and
    // independently of the metadata changes so a bad password doesn't
    // also block an otherwise-valid name/preference update in the same
    // request (and vice versa).
    if (password !== undefined) {
      if (typeof password !== 'string' || password.length < 8) {
        return NextResponse.json({ error: 'Password must be at least 8 characters' }, { status: 400 });
      }
      const { error: passwordError } = await supabaseServer.auth.admin.updateUserById(user.id, { password });
      if (passwordError) throw passwordError;
    }

    const changes: Record<string, unknown> = {};

    if (defaultFlatFee !== undefined) {
      const n = Number(defaultFlatFee);
      if (Number.isNaN(n) || n < 0) {
        return NextResponse.json({ error: 'defaultFlatFee must be a non-negative number' }, { status: 400 });
      }
      changes.default_flat_fee = n;
    }

    if (defaultListingFee !== undefined) {
      if (defaultListingFee === null || defaultListingFee === '') {
        changes.default_listing_fee = null;
      } else {
        const n = Number(defaultListingFee);
        if (Number.isNaN(n) || n < 0 || n > 10_000_000) {
          return NextResponse.json({ error: 'defaultListingFee must be a non-negative number' }, { status: 400 });
        }
        changes.default_listing_fee = Math.round(n * 100) / 100;
      }
    }

    if (defaultPercentFee !== undefined) {
      const n = Number(defaultPercentFee);
      if (Number.isNaN(n) || n < 0 || n > 100) {
        return NextResponse.json({ error: 'defaultPercentFee must be a number between 0 and 100' }, { status: 400 });
      }
      changes.default_percent_fee = n;
    }

    if (invoiceDueDays !== undefined) {
      const n = Number(invoiceDueDays);
      if (!Number.isInteger(n) || n < 1 || n > 365) {
        return NextResponse.json({ error: 'invoiceDueDays must be a whole number of days between 1 and 365' }, { status: 400 });
      }
      changes.invoice_due_days = n;
    }

    if (fullName !== undefined) {
      if (typeof fullName !== 'string') {
        return NextResponse.json({ error: 'fullName must be a string' }, { status: 400 });
      }
      changes.full_name = fullName.trim();
    }

    if (paymentPreference !== undefined) {
      if (paymentPreference !== 'stripe' && paymentPreference !== 'manual') {
        return NextResponse.json({ error: "paymentPreference must be 'stripe' or 'manual'" }, { status: 400 });
      }
      changes.payment_preference = paymentPreference;
    }

    if (dueDateWorkflowEnabled !== undefined) {
      changes.due_date_workflow_enabled = Boolean(dueDateWorkflowEnabled);
    }

    if (dueDateWorkflowSteps !== undefined) {
      if (!Array.isArray(dueDateWorkflowSteps)) {
        return NextResponse.json({ error: 'dueDateWorkflowSteps must be an array' }, { status: 400 });
      }
      // Re-keyed by the canonical Baseline step names rather than trusted
      // as submitted, so a malformed or reordered payload can't smuggle in
      // an unexpected step or drop one silently.
      const byName = new Map(
        dueDateWorkflowSteps
          .filter((s): s is { name?: unknown; dueDate?: unknown } => !!s && typeof s === 'object')
          .map((s) => [String((s as { name?: unknown }).name), (s as { dueDate?: unknown }).dueDate])
      );
      changes.due_date_workflow_steps = TASK_TEMPLATE.map((name) => ({
        name,
        dueDate: normalizeDueDateSpec(byName.get(name)),
      }));
    }

    // Set by onboarding's final "Go to Dashboard" button, so DashboardLayout
    // never sends this account through the wizard again regardless of how
    // many agents it happens to have. See lib/onboarding.ts.
    if (onboardingCompleted !== undefined) {
      changes.onboarding_completed = Boolean(onboardingCompleted);
    }

    // Set when the person finishes or skips the in-dashboard first-run guide
    // (components/FirstRunGuide.tsx); false restarts it from the menu.
    if (firstRunGuideDone !== undefined) {
      changes.first_run_guide_done = Boolean(firstRunGuideDone);
    }

    if (firstRunListingGuideDone !== undefined) {
      changes.first_run_listing_guide_done = Boolean(firstRunListingGuideDone);
    }

    // Remember that a first-visit page hint was shown (see components/PageHint.tsx).
    if (typeof seenHint === 'string' && /^[a-z-]{1,40}$/.test(seenHint)) {
      const { data: current } = await supabaseServer.auth.admin.getUserById(user.id);
      const existing = current?.user?.user_metadata?.seen_hints;
      const list = Array.isArray(existing) ? existing.filter((h: unknown): h is string => typeof h === 'string') : [];
      if (!list.includes(seenHint)) changes.seen_hints = [...list, seenHint];
    }

    const updatedMetadata = await mergeUserMetadata(user.id, changes);

    // Re-read app_metadata (plan) fresh too, for the same reason the
    // user_metadata merge above does: the Stripe webhook may have just
    // written a new plan.
    const { data: fresh } = await supabaseServer.auth.admin.getUserById(user.id);
    return NextResponse.json(
      shapeUser({
        id: user.id,
        email: user.email,
        user_metadata: updatedMetadata,
        app_metadata: fresh?.user?.app_metadata ?? user.app_metadata,
      })
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Error updating account settings:', error);
    return NextResponse.json({ error: 'Failed to update account settings' }, { status: 500 });
  }
}
