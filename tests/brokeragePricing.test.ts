import { describe, expect, it } from 'vitest';
import { BROKERAGE_PRICING, cheaperTier, estimatedMonthly, extraAgents } from '@/lib/brokeragePricing';
import { BROKERAGE_TIERS } from '@/lib/marketingPricing';
import { brokerageHas, resolveAgentAccess } from '@/lib/tiers';

describe('brokerage pricing', () => {
  it('matches the published examples for Basic and Pro', () => {
    const basic = { 5: 99, 10: 99, 15: 174, 20: 249, 25: 324, 30: 399, 40: 549, 50: 699 };
    const pro = { 5: 199, 10: 199, 15: 199, 20: 199, 25: 199, 30: 299, 40: 499, 50: 699 };
    for (const [n, price] of Object.entries(basic)) expect(estimatedMonthly('basic', Number(n))).toBe(price);
    for (const [n, price] of Object.entries(pro)) expect(estimatedMonthly('pro', Number(n))).toBe(price);
  });
  it('never charges the included agents again', () => {
    expect(extraAgents('basic', 10)).toBe(0);
    expect(extraAgents('basic', 11)).toBe(1);
    expect(extraAgents('pro', 25)).toBe(0);
    expect(extraAgents('pro', 26)).toBe(1);
    expect(extraAgents('pro', 0)).toBe(0);
  });
  it('the public site reads the same numbers', () => {
    expect(BROKERAGE_TIERS.basic.price).toBe(`$${BROKERAGE_PRICING.basic.base}`);
    expect(BROKERAGE_TIERS.pro.agents).toBe(BROKERAGE_PRICING.pro.includedAgents);
    expect(BROKERAGE_TIERS.extraAgent).toEqual({ basic: '$15', pro: '$20' });
  });
});

describe('which tier costs less', () => {
  it('Basic up to 16 agents, Pro from 17 to 50, a tie at 50, then Basic again', () => {
    expect(cheaperTier(10).tier).toBe('basic');
    expect(cheaperTier(16)).toMatchObject({ tier: 'basic', basic: 189, pro: 199, saving: 10 });
    expect(cheaperTier(17)).toMatchObject({ tier: 'pro', basic: 204, pro: 199, saving: 5 });
    expect(cheaperTier(25)).toMatchObject({ tier: 'pro', basic: 324, pro: 199, saving: 125 });
    expect(cheaperTier(50)).toMatchObject({ tier: 'pro', saving: 0 });
    expect(cheaperTier(51)).toMatchObject({ tier: 'basic', basic: 714, pro: 719, saving: 5 });
    expect(cheaperTier(100)).toMatchObject({ basic: 1449, pro: 1699 });
  });
  it('is the same answer the published copy gives', () => {
    // The site says Pro costs less from 17 to 50 agents. If a price changes, this fails and the copy must be revisited.
    for (let n = 17; n <= 50; n++) expect(cheaperTier(n).tier).toBe('pro');
    for (let n = 1; n <= 16; n++) expect(cheaperTier(n).tier).toBe('basic');
    for (let n = 51; n <= 300; n++) expect(cheaperTier(n).tier).toBe('basic');
  });
});

describe('brokerage tier entitlements', () => {
  it('keeps the oversight basics, the six rules and commissions on Basic', () => {
    for (const f of ['dashboard', 'file_review', 'commission_statements', 'reporting_basic', 'multiple_administrators'] as const) expect(brokerageHas('basic', f)).toBe(true);
  });
  it('puts workflows, deeper reports, deal-type lists and scoped roles on Pro only', () => {
    for (const f of ['custom_workflows', 'reporting_advanced', 'advanced_analytics', 'compliance_templates_advanced', 'advanced_permissions'] as const) {
      expect(brokerageHas('basic', f)).toBe(false);
      expect(brokerageHas('pro', f)).toBe(true);
    }
  });
  it('sponsors Agent Pro only through a Pro brokerage, and an own subscription wins', () => {
    const none = { ownSubscription: false, adminGrant: false, brokerage: null, invitedByCoordinator: false };
    expect(resolveAgentAccess({ ...none, brokerage: { inGoodStanding: true, tier: 'pro' } })).toEqual({ level: 'pro', source: 'brokerage' });
    expect(resolveAgentAccess({ ...none, brokerage: { inGoodStanding: true, tier: 'basic' } })).toEqual({ level: 'basic', source: 'brokerage' });
    expect(resolveAgentAccess({ ...none, ownSubscription: true, brokerage: { inGoodStanding: true, tier: 'basic' } })).toEqual({ level: 'pro', source: 'own_subscription' });
    expect(resolveAgentAccess({ ...none, brokerage: { inGoodStanding: false, tier: 'pro' } })).toEqual({ level: 'none', source: null });
  });
});
