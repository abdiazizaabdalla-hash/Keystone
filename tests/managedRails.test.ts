import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabaseServer: {}, supabase: {} }));
vi.mock('@/lib/stripe', () => ({ stripe: {} }));
vi.mock('@/lib/stripeCustomerEnsure', () => ({ ensureStripeCustomerId: async () => 'cus_1' }));

import { railsAllowed, stripeRails } from '@/lib/managed/rails';
import { validateHandOff } from '@/lib/managed/service';
import { isFeatureOn } from '@/lib/features';

const env = { ...process.env };
afterEach(() => { process.env = { ...env }; });

describe('payment rails guard', () => {
  it('allows Stripe test keys only, until live is switched on on purpose', () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_123'; delete process.env.MANAGED_STRIPE_LIVE;
    expect(railsAllowed().ok).toBe(true);
    process.env.STRIPE_SECRET_KEY = 'sk_live_123';
    expect(railsAllowed()).toMatchObject({ ok: false });
    process.env.MANAGED_STRIPE_LIVE = '1';
    expect(railsAllowed().ok).toBe(true);
    process.env.STRIPE_SECRET_KEY = '';
    expect(railsAllowed()).toMatchObject({ ok: false });
  });
  it('refuses to invoice or pay with a live key and never reaches Stripe', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_live_123'; delete process.env.MANAGED_STRIPE_LIVE;
    expect(await stripeRails.invoicePayer({ requestId: 'r', payerUserId: 'p', description: 'd', amountCents: 100, idempotencyKey: 'k' })).toEqual({ ok: true, invoiceId: 'manual:r' }); // the invoice exists on RelayManaged; Stripe is never reached
    expect(await stripeRails.payCoordinator({ requestId: 'r', tcUserId: 't', amountCents: 100, idempotencyKey: 'k' })).toMatchObject({ ok: false, reason: 'payments_off' });
  });
});

describe('hand-off validation', () => {
  const ok = { kind: 'transaction' as const, fileId: 'f1', city: 'Austin', state: 'TX', dealType: 'Resale', keyDate: '2027-02-01' };
  it('accepts a complete request', () => expect(validateHandOff(ok, '2026-12-02')).toBeNull());
  it('explains what is missing', () => {
    expect(validateHandOff({ ...ok, kind: undefined }, '2026-12-02')).toMatch(/transaction or a listing/);
    expect(validateHandOff({ ...ok, fileId: '' }, '2026-12-02')).toMatch(/file/);
    // A request with no file yet (the file is created after a coordinator accepts) is valid.
    expect(validateHandOff({ ...ok, fileId: undefined }, '2026-12-02', { needsFile: false })).toBeNull();
    expect(validateHandOff({ ...ok, fileId: undefined, city: '' }, '2026-12-02', { needsFile: false })).toMatch(/city/i);
    expect(validateHandOff({ ...ok, city: ' ' }, '2026-12-02')).toMatch(/city/);
    expect(validateHandOff({ ...ok, state: 'Texas' }, '2026-12-02')).toMatch(/2-letter/);
    expect(validateHandOff({ ...ok, dealType: 'Castle' }, '2026-12-02')).toMatch(/deal type/);
    expect(validateHandOff({ ...ok, keyDate: '2020-01-01' }, '2026-12-02')).toMatch(/passed/);
    expect(validateHandOff({ ...ok, kind: 'listing', keyDate: '' }, '2026-12-02')).toMatch(/list date/);
  });
});

describe('feature flag', () => {
  it('managed is off unless the environment turns it on', () => {
    expect(isFeatureOn('managed', '')).toBe(false);
    expect(isFeatureOn('managed', 'brokerage')).toBe(false);
    expect(isFeatureOn('managed', 'brokerage,managed')).toBe(true);
  });
});

import { handOffPath } from '@/lib/managed/service';
describe('who may hand a file off', () => {
  it('the owner, or the brokerage owner of an agent on the active roster, and nobody else', () => {
    expect(handOffPath('agent1', 'agent1', [])).toBe('owner');
    expect(handOffPath('broker', 'agent1', ['agent1', 'agent2'])).toBe('brokerage');
    expect(handOffPath('broker', 'stranger', ['agent1'])).toBeNull();
    expect(handOffPath('other', 'agent1', [])).toBeNull();
    expect(handOffPath('x', null, ['x'])).toBeNull();
  });
});
