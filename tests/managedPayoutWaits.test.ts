import { describe, expect, it } from 'vitest';
import { runSettlement, type PaymentRails } from '@/lib/managed/payouts';

const plan = { payoutCents: 15000, invoiceCents: 50000, idempotency: { payout: 'p', invoice: 'i' } };
const ctx = { requestId: 'r', tcUserId: 't', payerUserId: 'c', address: '1 Main' };
const rails = (pay: Awaited<ReturnType<PaymentRails['payCoordinator']>>): PaymentRails => ({ invoicePayer: async () => ({ ok: true, invoiceId: 'in_1' }), payCoordinator: async () => pay });

describe('settlement waits instead of failing', () => {
  it('waits when the coordinator has not connected Stripe', async () => {
    expect(await runSettlement(rails({ ok: false, reason: 'tc_not_onboarded', message: 'connect' }), plan, ctx)).toMatchObject({ status: 'payout_waiting', invoiceId: 'in_1' });
  });
  it('waits when the platform balance is not funded', async () => {
    expect(await runSettlement(rails({ ok: false, reason: 'platform_balance_low', message: 'fund' }), plan, ctx)).toMatchObject({ status: 'payout_waiting' });
  });
  it('fails on a real Stripe error and settles on success', async () => {
    expect(await runSettlement(rails({ ok: false, reason: 'stripe_error', message: 'boom' }), plan, ctx)).toMatchObject({ status: 'failed' });
    expect(await runSettlement(rails({ ok: false, reason: 'payments_off', message: 'off' }), plan, ctx)).toMatchObject({ status: 'payout_waiting' });
    expect(await runSettlement(rails({ ok: true, transferId: 'tr_1' }), plan, ctx)).toMatchObject({ status: 'settled' });
  });
});
