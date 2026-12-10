import { addBusinessDays } from '../businessDays';
import { AUTO_CONFIRM_BUSINESS_DAYS, type Confirmation, type ManagedPricing, type PayerType } from './types';

// Closing and payment. A managed file is paid out only after BOTH sides confirm the administrative work is complete (Clear to Close, not the closing itself):
//   coordinator: "Clear to Close"      client (agent or brokerage): "Clear to Close confirmed"
// If the client does not answer within AUTO_CONFIRM_BUSINESS_DAYS of the coordinator confirming, the client side is
// confirmed automatically (marked auto) unless the client opened a dispute or an admin paused it.
// When both sides are confirmed: the file is closed and marked paid, the coordinator payout is released, and the payer is invoiced.

export type ClosingState = 'open' | 'awaiting_client' | 'awaiting_coordinator' | 'confirmed' | 'disputed';

const dayOf = (iso: string) => iso.slice(0, 10);
export const autoConfirmDay = (coordinatorConfirmedAt: string) => addBusinessDays(dayOf(coordinatorConfirmedAt), AUTO_CONFIRM_BUSINESS_DAYS);

/** Adds the automatic client confirmation when it is due. Returns the confirmations to act on. */
export function effectiveConfirmations(confs: Confirmation[], now: Date, opts: { disputed?: boolean; paused?: boolean } = {}): Confirmation[] {
  const coord = confs.find((c) => c.party === 'coordinator');
  const client = confs.find((c) => c.party === 'client');
  if (coord && !client && !opts.disputed && !opts.paused && dayOf(now.toISOString()) >= autoConfirmDay(coord.at)) {
    return [...confs, { party: 'client', at: now.toISOString(), auto: true }];
  }
  return confs;
}

export function closingState(confs: Confirmation[], opts: { disputed?: boolean } = {}): ClosingState {
  if (opts.disputed) return 'disputed';
  const coord = confs.some((c) => c.party === 'coordinator'), client = confs.some((c) => c.party === 'client');
  if (coord && client) return 'confirmed';
  if (coord) return 'awaiting_client';
  if (client) return 'awaiting_coordinator';
  return 'open';
}

export interface SettlementPlan {
  ready: boolean;
  reason?: string;
  payoutCents: number; // to the coordinator
  invoiceCents: number; // to the payer
  payer: PayerType;
  idempotency: { payout: string; invoice: string };
}

/** Everything the money step needs, decided in one place. Keys make a retry safe: the same file can never pay or invoice twice. */
export function settlementPlan(params: { requestId: string; payer: PayerType; pricing: ManagedPricing; confirmations: Confirmation[]; disputed?: boolean; alreadyPaid?: boolean; depositCents?: number }): SettlementPlan {
  const base = { payoutCents: Math.max(0, params.pricing.payoutCents - params.pricing.retentionCents), invoiceCents: Math.max(0, params.pricing.feeCents - Math.max(0, params.depositCents ?? 0)), payer: params.payer, idempotency: { payout: `managed-payout:${params.requestId}`, invoice: `managed-invoice:${params.requestId}` } };
  if (params.alreadyPaid) return { ...base, ready: false, reason: 'already_settled' };
  const state = closingState(params.confirmations, { disputed: params.disputed });
  if (state === 'disputed') return { ...base, ready: false, reason: 'disputed' };
  if (state !== 'confirmed') return { ...base, ready: false, reason: state };
  if (params.pricing.payoutCents > params.pricing.feeCents) return { ...base, ready: false, reason: 'payout_exceeds_fee' };
  return { ...base, ready: true };
}

/** Wording for each side so nobody has to guess what pressing the button means. */
export const CONFIRM_COPY = {
  coordinator: { button: 'Mark Clear to Close', help: 'You are saying every administrative task and document on this file is complete and it is Clear to Close. The fee does not depend on the sale closing. You are paid in the next biweekly payout run after the agent or brokerage also confirms. Payment is released after the agent or brokerage also confirms.' },
  client: { button: 'Confirm Clear to Close', help: 'You are saying the file is Clear to Close and the coordinator has completed the administrative work. This releases the coordinator’s payment and bills the fee for this file.' },
} as const;
