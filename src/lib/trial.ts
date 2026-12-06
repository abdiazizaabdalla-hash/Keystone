import { isApprovedManagedCoordinator } from './managed/coordinatorGate';
import { DEFAULT_PLAN, getPlan } from './plans';
import { compStatus } from './compPeriod';
import { getStripeCustomerByUserId } from './stripeCustomers';
import { getUserPlan } from './privileged';
import { assertNotCollaborator } from './workspaceGuard';
import { hasBrokerageAccess } from './brokerageAccessMeta';

// Starter used to be free forever. It's now a 30-day
// trial, after which the account needs to add
// payment ($19/month, via the same Stripe Checkout flow as Pro/Team — see
// lib/stripe.ts) to keep creating or editing anything.
//
// This cutoff is what makes that change non-retroactive: only accounts
// created on or after it are ever subject to the trial/paywall at all.
// Every Starter account that existed before this shipped keeps the old
// free-forever behavior, permanently — see getTrialStatus below.
export const TRIAL_ENFORCEMENT_START = new Date('2026-09-23T00:00:00Z');

// New accounts get a 14-day trial. Accounts created before this date are mid-trial
// on the earlier 30-day clock and keep it, so nobody's trial is cut short.
export const SHORT_TRIAL_START = new Date('2026-11-14T00:00:00Z');
export const TRIAL_DAYS = 14;
export const LEGACY_TRIAL_DAYS = 30;

// Parses a timestamp as UTC. Strings with no timezone designator (e.g.
// TIMESTAMP WITHOUT TIME ZONE columns, serialized like
// "2026-09-23T05:06:43.285") would otherwise be read in this process's local
// timezone; append 'Z' when nothing's already there. Supabase Auth's
// user.created_at already carries an offset, so this is a no-op for it.
function parseUtc(value: string): Date {
  const hasOffset = /Z$|[+-]\d{2}:?\d{2}$/.test(value);
  return new Date(hasOffset ? value : `${value}Z`);
}

export interface TrialStatus {
  /** false = this account is grandfathered in; never enforced, ignore the rest. */
  applies: boolean;
  trialEndsAt: Date | null;
  expired: boolean;
  /** What ends the trial: the trial clock. Null when the trial doesn't apply. */
  endedBy: 'time' | null;
}

/**
 * Computes where a Starter account stands relative to its trial. Doesn't
 * care what plan the account is actually on — callers check that first
 * (see assertTrialActive below) since Pro/Team and an already-paying
 * Starter account never need this at all.
 *
 * The trial is a flat 14 days from account creation (30 for accounts created before SHORT_TRIAL_START), regardless of any
 * transaction or invoice activity.
 */
export async function getTrialStatus(
  userId: string,
  userCreatedAt: string,
  appMetadata?: Record<string, unknown> | null
): Promise<TrialStatus> {
  // Admin override (set from the admin page): an explicit trial end date for
  // testing what happens when a trial ends (or to extend one). It wins over
  // the trial clock and applies even to grandfathered accounts.
  const override = appMetadata?.trial_ends_at;
  if (typeof override === 'string' && override) {
    const overrideEnd = new Date(override);
    if (!Number.isNaN(overrideEnd.getTime())) {
      return {
        applies: true,
        trialEndsAt: overrideEnd,
        expired: Date.now() >= overrideEnd.getTime(),
        endedBy: 'time',
      };
    }
  }

  const createdAt = parseUtc(userCreatedAt);

  if (createdAt < TRIAL_ENFORCEMENT_START) {
    return { applies: false, trialEndsAt: null, expired: false, endedBy: null };
  }

  const days = createdAt < SHORT_TRIAL_START ? LEGACY_TRIAL_DAYS : TRIAL_DAYS;
  const timeLimit = new Date(createdAt.getTime() + days * 24 * 60 * 60 * 1000);

  return {
    applies: true,
    trialEndsAt: timeLimit,
    expired: Date.now() >= timeLimit.getTime(),
    endedBy: 'time',
  };
}

export class TrialExpiredError extends Error {
  status = 402;
  trialEndsAt: string | null;
  endedBy: 'time' | null;

  constructor(message: string, trialEndsAt: Date | null, endedBy: 'time' | null) {
    super(message);
    this.name = 'TrialExpiredError';
    this.trialEndsAt = trialEndsAt ? trialEndsAt.toISOString() : null;
    this.endedBy = endedBy;
  }
}

type MinimalUser = {
  id: string;
  created_at: string;
  app_metadata?: Record<string, unknown> | null;
};

/**
 * Called at the top of every mutating route that creates or edits work
 * (transactions, agents, tasks, documents, invoices). No-ops for anyone
 * not on Starter, and for a Starter account that's already paying for it
 * post-trial (tracked in stripe_customers exactly like Pro/Team — see
 * stripe/webhook/route.ts, which upserts that row on
 * checkout.session.completed regardless of which of the three plans was
 * purchased). Throws TrialExpiredError (handle it like AuthError — catch
 * it and return its .status) once the trial's actually over.
 */
export async function assertTrialActive(
  user: MinimalUser,
  options: { allowCollaborator?: boolean } = {}
): Promise<void> {
  // A free agent portal login (an invited collaborator) may work on the deals a
  // paying coordinator added them to, but may not create or edit work in a
  // workspace of their own. Every route that guards workspace writes with this
  // function therefore refuses them. The few routes that agents legitimately
  // share (direct messages) opt in with { allowCollaborator: true }, and the
  // routes that already branch on the caller being an agent never reach this.
  if (!options.allowCollaborator) assertNotCollaborator(user);
  // RelayManaged: an approved coordinator works managed files without a Relay subscription.
  if (await isApprovedManagedCoordinator(user.id)) return;
  // An agent whose workspace comes from their brokerage (Agent Basic) is free: the Starter trial and its paywall do not apply.
  if (hasBrokerageAccess(user)) return;
  const planId = (getUserPlan(user) as string | undefined) || DEFAULT_PLAN;
  if (planId !== 'starter') {
    // A paid plan an admin gave for free until a date ("comp"): fine until that date, then payment is needed.
    const comp = compStatus(user.app_metadata);
    if (!comp.applies || !comp.expired) return;
    const paid = await getStripeCustomerByUserId(user.id);
    if (paid?.plan === planId && !!paid.stripe_subscription_id && ['active', 'trialing'].includes(paid.subscription_status || '')) return;
    const plan = getPlan(planId);
    throw new TrialExpiredError(
      `Your complimentary ${plan.name} period has ended. Add payment (${plan.price}/month) to keep creating and editing on Relay.`,
      comp.endsAt,
      'time'
    );
  }

  const billing = await getStripeCustomerByUserId(user.id);
  const hasActivePaidStarter =
    billing?.plan === 'starter' &&
    !!billing.stripe_subscription_id &&
    ['active', 'trialing'].includes(billing.subscription_status || '');
  if (hasActivePaidStarter) return;

  const status = await getTrialStatus(user.id, user.created_at, user.app_metadata);
  if (status.applies && status.expired) {
    throw new TrialExpiredError(
      'Your free Starter trial has ended. Add payment ($19/month) to keep creating and editing on Relay.',
      status.trialEndsAt,
      status.endedBy
    );
  }
}
