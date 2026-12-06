import { describe, expect, it } from 'vitest';
import { isPaymentOption, splitFee, upfrontPercent } from '../src/lib/managed/upfront';
import { settlementPlan } from '../src/lib/managed/settlement';

describe('pay up front', () => {
  it('defaults to nothing due up front (testing) until a percent is set', () => {
    expect(upfrontPercent(undefined)).toBe(0);
    expect(upfrontPercent('abc')).toBe(0);
    expect(splitFee(50000, 'split', 0)).toEqual({ dueNowCents: 0, atClosingCents: 50000 });
    expect(splitFee(50000, 'full', 0)).toEqual({ dueNowCents: 0, atClosingCents: 50000 });
  });
  it('splits 30/70 at 30 percent, and charges everything now for full', () => {
    expect(upfrontPercent('30')).toBe(30);
    expect(splitFee(50000, 'split', 30)).toEqual({ dueNowCents: 15000, atClosingCents: 35000 });
    expect(splitFee(25000, 'split', 30)).toEqual({ dueNowCents: 7500, atClosingCents: 17500 });
    expect(splitFee(50000, 'full', 30)).toEqual({ dueNowCents: 50000, atClosingCents: 0 });
  });
  it('caps the percent at 100 and never exceeds the fee', () => {
    expect(upfrontPercent('250')).toBe(100);
    expect(splitFee(50000, 'split', 100).atClosingCents).toBe(0);
  });
  it('validates the option', () => { expect(isPaymentOption('split')).toBe(true); expect(isPaymentOption('x')).toBe(false); });
  it('the closing invoice is only what is left after the deposit', () => {
    const base = { requestId: 'r', payer: 'agent' as const, pricing: { feeCents: 50000, payoutCents: 15000, retentionCents: 0 }, confirmations: [{ party: 'coordinator' as const, at: 'x' }, { party: 'client' as const, at: 'x' }] };
    expect(settlementPlan({ ...base, depositCents: 15000 }).invoiceCents).toBe(35000);
    expect(settlementPlan({ ...base, depositCents: 50000 }).invoiceCents).toBe(0);
    expect(settlementPlan({ ...base }).invoiceCents).toBe(50000);
    expect(settlementPlan({ ...base, depositCents: 99999 }).invoiceCents).toBe(0);
  });
});
