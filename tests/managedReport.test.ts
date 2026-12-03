import { describe, expect, it } from 'vitest';
import { buildReport } from '@/lib/managed/report';
import { emailLink } from '@/lib/managed/links';

const req = (o: Partial<{ status: string; tc_user_id: string | null; created_at: string; assigned_at: string | null; payout_cents: number; fee_cents: number }>) => ({ status: 'submitted', tc_user_id: null, created_at: '2026-12-01T00:00:00Z', assigned_at: null, payout_cents: 15000, fee_cents: 50000, ...o });

describe('managed report', () => {
  it('counts files, money and margin from settled lines only', () => {
    const r = buildReport(
      [req({ status: 'closed', tc_user_id: 'a', assigned_at: '2026-12-01T06:00:00Z' }), req({ status: 'assigned', tc_user_id: 'a', assigned_at: '2026-12-01T12:00:00Z' }), req({ status: 'cancelled', tc_user_id: 'b' }), req({})],
      [{ kind: 'invoice', status: 'settled', amount_cents: 50000 }, { kind: 'payout', status: 'settled', amount_cents: 15000 }, { kind: 'payout', status: 'waiting', amount_cents: 15000 }, { kind: 'invoice', status: 'failed', amount_cents: 50000 }]
    );
    expect(r.byStatus).toEqual({ closed: 1, assigned: 1, cancelled: 1, submitted: 1 });
    expect(r.invoicedCents).toBe(50000);
    expect(r.paidOutCents).toBe(15000);
    expect(r.marginCents).toBe(35000);
    expect(r.waitingPayoutCents).toBe(15000);
    expect(r.avgHoursToAccept).toBe(9);
    expect(r.perCoordinator).toEqual([{ tcUserId: 'a', files: 2, closed: 1, earnedCents: 15000 }]);
  });
  it('has no average when nothing was accepted', () => { expect(buildReport([req({})], []).avgHoursToAccept).toBeNull(); });
});

describe('email links', () => {
  it('makes app links absolute for this deployment and leaves full links alone', () => {
    expect(emailLink('/dashboard/managed', 'https://x.test/')).toBe('https://x.test/dashboard/managed');
    expect(emailLink('https://other.test/a', 'https://x.test')).toBe('https://other.test/a');
  });
});
