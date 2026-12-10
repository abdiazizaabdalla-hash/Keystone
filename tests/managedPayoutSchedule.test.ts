import { describe, expect, it } from 'vitest';
import { isPayoutDay, nextPayoutDay } from '@/lib/managed/payoutSchedule';
import { runSettlement, type PaymentRails } from '@/lib/managed/payouts';

const A = '2026-12-18';
describe('biweekly payouts', () => {
  it('pays every 14 days from the first payout day', () => {
    expect(isPayoutDay('2026-12-18', A)).toBe(true);
    expect(isPayoutDay('2027-01-01', A)).toBe(true);
    expect(isPayoutDay('2026-12-25', A)).toBe(false);
    expect(isPayoutDay('2026-12-11', A)).toBe(false);
  });
  it('a file completed before a payout day is paid on it', () => {
    expect(nextPayoutDay('2026-12-10', A)).toBe('2026-12-18');
    expect(nextPayoutDay('2026-12-18', A)).toBe('2026-12-18');
    expect(nextPayoutDay('2026-12-19', A)).toBe('2027-01-01');
    expect(nextPayoutDay('2027-01-05', A)).toBe('2027-01-15');
  });
  it('between payout days the money waits and nothing is sent', async () => {
    let paid = 0;
    const rails: PaymentRails = { invoicePayer: async () => ({ ok: true, invoiceId: 'in_1' }), payCoordinator: async () => { paid++; return { ok: true, transferId: 'tr_1' }; } };
    const plan = { payoutCents: 19000, invoiceCents: 50000, idempotency: { payout: 'p', invoice: 'i' } };
    const ctx = { requestId: 'r', tcUserId: 't', payerUserId: 'c', address: 'x' };
    expect(await runSettlement(rails, plan, { ...ctx, payNow: false })).toEqual({ status: 'payout_waiting', reason: 'scheduled', invoiceId: 'in_1' });
    expect(paid).toBe(0);
    expect((await runSettlement(rails, plan, { ...ctx, payNow: true })).status).toBe('settled');
  });
});
