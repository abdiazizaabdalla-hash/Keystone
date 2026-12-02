import { describe, expect, it } from 'vitest';
import { autoConfirmDay, closingState, effectiveConfirmations, settlementPlan } from '@/lib/managed/settlement';
import { runSettlement, type PaymentRails } from '@/lib/managed/payouts';
import { DEFAULT_PRICING, type Confirmation } from '@/lib/managed/types';

const coord = (at = '2026-12-07T15:00:00Z'): Confirmation => ({ party: 'coordinator', at });
const client = (at = '2026-12-08T15:00:00Z'): Confirmation => ({ party: 'client', at });

describe('closing confirmation', () => {
  it('tracks who has confirmed', () => {
    expect(closingState([])).toBe('open');
    expect(closingState([coord()])).toBe('awaiting_client');
    expect(closingState([client()])).toBe('awaiting_coordinator');
    expect(closingState([coord(), client()])).toBe('confirmed');
    expect(closingState([coord(), client()], { disputed: true })).toBe('disputed');
  });
  it('auto-confirms the client after 5 business days, never earlier, never when disputed or paused', () => {
    expect(autoConfirmDay('2026-12-07T15:00:00Z')).toBe('2026-12-14'); // Mon + 5 business days
    expect(effectiveConfirmations([coord()], new Date('2026-12-11T12:00:00Z'))).toHaveLength(1);
    const later = effectiveConfirmations([coord()], new Date('2026-12-14T12:00:00Z'));
    expect(later).toHaveLength(2);
    expect(later[1]).toMatchObject({ party: 'client', auto: true });
    expect(effectiveConfirmations([coord()], new Date('2026-12-20T12:00:00Z'), { disputed: true })).toHaveLength(1);
    expect(effectiveConfirmations([coord()], new Date('2026-12-20T12:00:00Z'), { paused: true })).toHaveLength(1);
    expect(effectiveConfirmations([], new Date('2027-01-01T00:00:00Z'))).toHaveLength(0);
  });
});

describe('settlement plan', () => {
  const p = (o: Partial<Parameters<typeof settlementPlan>[0]> = {}) => settlementPlan({ requestId: 'r1', payer: 'brokerage', pricing: DEFAULT_PRICING, confirmations: [coord(), client()], ...o });
  it('is ready only when both sides confirmed, with $150 out and $500 invoiced', () => {
    const plan = p();
    expect(plan).toMatchObject({ ready: true, payoutCents: 15000, invoiceCents: 50000, payer: 'brokerage' });
    expect(p({ confirmations: [coord()] })).toMatchObject({ ready: false, reason: 'awaiting_client' });
    expect(p({ confirmations: [client()] })).toMatchObject({ ready: false, reason: 'awaiting_coordinator' });
    expect(p({ disputed: true })).toMatchObject({ ready: false, reason: 'disputed' });
    expect(p({ alreadyPaid: true })).toMatchObject({ ready: false, reason: 'already_settled' });
  });
  it('never pays a coordinator more than the fee, and retention reduces the payout', () => {
    expect(p({ pricing: { feeCents: 10000, payoutCents: 15000, retentionCents: 0 } })).toMatchObject({ ready: false, reason: 'payout_exceeds_fee' });
    expect(p({ pricing: { ...DEFAULT_PRICING, retentionCents: 1000 } }).payoutCents).toBe(14000);
  });
  it('uses stable idempotency keys so a retry cannot double pay', () => {
    expect(p().idempotency).toEqual(p().idempotency);
    expect(p().idempotency.payout).toBe('managed-payout:r1');
  });
});

function fake(over: Partial<PaymentRails> = {}) {
  const calls: string[] = [];
  const rails: PaymentRails = {
    async invoicePayer(r) { calls.push('invoice:' + r.amountCents); return { ok: true, invoiceId: 'in_1' }; },
    async payCoordinator(r) { calls.push('pay:' + r.amountCents); return { ok: true, transferId: 'tr_1' }; },
    ...over,
  };
  return { rails, calls };
}
const ctx = { requestId: 'r1', tcUserId: 't1', payerUserId: 'p1', address: '1 Main St' };
const plan = settlementPlan({ requestId: 'r1', payer: 'brokerage', pricing: DEFAULT_PRICING, confirmations: [coord(), client()] });

describe('running the money step', () => {
  it('invoices the payer then pays the coordinator', async () => {
    const { rails, calls } = fake();
    expect(await runSettlement(rails, plan, ctx)).toEqual({ status: 'settled', transferId: 'tr_1', invoiceId: 'in_1' });
    expect(calls).toEqual(['invoice:50000', 'pay:15000']);
  });
  it('keeps the payout waiting, not failed, when the coordinator has not finished Stripe onboarding', async () => {
    const { rails } = fake({ async payCoordinator() { return { ok: false, reason: 'tc_not_onboarded', message: 'Finish Stripe setup' }; } });
    expect(await runSettlement(rails, plan, ctx)).toEqual({ status: 'payout_waiting', reason: 'Finish Stripe setup', invoiceId: 'in_1' });
  });
  it('does not pay anyone when the invoice fails', async () => {
    const { rails, calls } = fake({ async invoicePayer() { return { ok: false, message: 'declined' }; } });
    expect(await runSettlement(rails, plan, ctx)).toEqual({ status: 'failed', message: 'declined' });
    expect(calls).toEqual([]);
  });
  it('reports a Stripe error on payout as failed', async () => {
    const { rails } = fake({ async payCoordinator() { return { ok: false, reason: 'stripe_error', message: 'boom' }; } });
    expect((await runSettlement(rails, plan, ctx)).status).toBe('failed');
  });
});
