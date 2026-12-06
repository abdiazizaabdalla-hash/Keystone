import { describe, expect, it } from 'vitest';
import { invoiceLabel, invoiceSummary, payoutLabel, payoutSummary } from '@/lib/managed/payments';

describe('managed payments summaries', () => {
  it('sums coordinator payouts by state', () => {
    const s = payoutSummary([
      { kind: 'payout', status: 'settled', amount_cents: 11500 }, { kind: 'payout', status: 'waiting', amount_cents: 15000 },
      { kind: 'invoice', status: 'settled', amount_cents: 50000 },
    ], 30000);
    expect(s.paidCents).toBe(11500); expect(s.waitingCents).toBe(15000); expect(s.inProgressCents).toBe(30000);
  });
  it('splits invoices into paid and due', () => {
    const s = invoiceSummary([
      { kind: 'invoice', status: 'settled', amount_cents: 50000, paid_at: '2026-12-01' }, { kind: 'invoice', status: 'settled', amount_cents: 50000, paid_at: null },
      { kind: 'invoice', status: 'pending', amount_cents: 50000 }, { kind: 'payout', status: 'settled', amount_cents: 15000 },
    ], 100000);
    expect(s.settledCents).toBe(100000); expect(s.paidCents).toBe(50000); expect(s.dueCents).toBe(50000); expect(s.upcomingCents).toBe(100000);
  });
  it('labels each state in plain words', () => {
    expect(payoutLabel('waiting').tone).toBe('action');
    expect(invoiceLabel('settled', null).text).toMatch(/Due/);
    expect(invoiceLabel('settled', '2026-12-01').text).toBe('Paid');
  });
});
