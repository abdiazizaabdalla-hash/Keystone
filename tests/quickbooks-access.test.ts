import { afterEach, describe, expect, it } from 'vitest';
import { quickbooksAvailableFor } from '@/lib/quickbooksApi';

const KEYS = ['QUICKBOOKS_CLIENT_ID', 'QUICKBOOKS_CLIENT_SECRET', 'QUICKBOOKS_BETA_ONLY', 'QUICKBOOKS_BETA_EMAILS'];
afterEach(() => { for (const k of KEYS) delete process.env[k]; });

describe('QuickBooks availability', () => {
  it('is off when QuickBooks is not set up on the server', () => {
    expect(quickbooksAvailableFor('a@b.com')).toBe(false);
  });
  it('is on for everyone once it is set up', () => {
    process.env.QUICKBOOKS_CLIENT_ID = 'id'; process.env.QUICKBOOKS_CLIENT_SECRET = 'secret';
    expect(quickbooksAvailableFor('anyone@example.com')).toBe(true);
    expect(quickbooksAvailableFor(null)).toBe(true);
  });
  it('can be switched back to a short list', () => {
    process.env.QUICKBOOKS_CLIENT_ID = 'id'; process.env.QUICKBOOKS_CLIENT_SECRET = 'secret';
    process.env.QUICKBOOKS_BETA_ONLY = 'true'; process.env.QUICKBOOKS_BETA_EMAILS = 'ok@x.com';
    expect(quickbooksAvailableFor('ok@x.com')).toBe(true);
    expect(quickbooksAvailableFor('no@x.com')).toBe(false);
  });
});
