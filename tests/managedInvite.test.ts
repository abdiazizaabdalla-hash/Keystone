import { describe, expect, it } from 'vitest';
import { inviteEmail, leadToApplication } from '../src/lib/managed/inviteRules';

describe('careers lead to coordinator profile', () => {
  const lead = { states: 'OK, TX', years: '2', capacity: '12', types: 'All types', businessWebsite: 'gtcllc.com', business: 'GTC LLC', experience: 'real test' };
  it('copies the application across', () => {
    const a = leadToApplication(lead);
    expect(a).toMatchObject({ states: ['OK', 'TX'], capacity: 12, years: 2, website: 'https://gtcllc.com', business: 'GTC LLC', bio: 'real test' });
    expect(a.dealTypes).toEqual(['Resale', 'New build', 'Commercial', 'Land']);
  });
  it('caps big team capacity at 30 and keeps a chosen subset of types', () => {
    const a = leadToApplication({ ...lead, capacity: '120', types: 'Resale, Commercial' });
    expect(a.capacity).toBe(30); expect(a.dealTypes).toEqual(['Resale', 'Commercial']);
  });
  it('falls back to all deal types when none match and tolerates bad numbers', () => {
    const a = leadToApplication({ ...lead, types: 'Leasing / rentals', capacity: 'x', years: '-4' });
    expect(a.dealTypes.length).toBe(4); expect(a.capacity).toBe(5); expect(a.years).toBe(0);
  });
});

describe('invite email', () => {
  it('addresses the applicant and contains the link and the expiry fallback', () => {
    const m = inviteEmail({ name: 'Pat Lee', link: 'https://x.test/l', appUrl: 'https://relaymanaged.com' });
    expect(m.subject).toMatch(/approved/i);
    expect(m.text).toContain('Hi Pat,'); expect(m.text).toContain('https://x.test/l'); expect(m.text).toContain('/auth/forgot-password');
  });
});

import { DEFAULT_PRICING, MIN_PAYOUT_CENTS } from '@/lib/managed/types';
describe('coordinator payout floor', () => {
  it('default payout meets the $150 contractual minimum', () => {
    expect(MIN_PAYOUT_CENTS).toBe(15000);
    expect(DEFAULT_PRICING.payoutCents).toBeGreaterThanOrEqual(MIN_PAYOUT_CENTS);
  });
});

import { LISTING_PAYOUT_CENTS } from '@/lib/managed/types';
describe('listing payout', () => {
  it('is $90 and lower than the transaction floor, so the floor must not apply to listings', () => {
    expect(LISTING_PAYOUT_CENTS).toBe(9000);
    expect(LISTING_PAYOUT_CENTS).toBeLessThan(MIN_PAYOUT_CENTS);
    expect(LISTING_PAYOUT_CENTS).toBeLessThanOrEqual(DEFAULT_PRICING.feeCents);
  });
});
