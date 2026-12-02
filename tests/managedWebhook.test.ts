import { describe, expect, it, vi, beforeEach } from 'vitest';
const retrieve = vi.fn();
const update = vi.fn(() => ({ eq: () => ({ eq: () => ({}) }) }));
vi.mock('@/lib/stripe', () => ({ stripe: { invoices: { retrieve: (...a: unknown[]) => retrieve(...a) } } }));
vi.mock('@/lib/supabase', () => ({ supabaseServer: { from: () => ({ update, insert: () => ({}) }) } }));
import { isManagedCharge, recordManagedInvoicePaid } from '@/lib/managed/webhook';
import type Stripe from 'stripe';

beforeEach(() => { retrieve.mockReset(); update.mockClear(); });
const charge = (invoice: unknown) => ({ id: 'ch_1', invoice }) as unknown as Stripe.Charge;

describe('managed invoices on the shared webhook', () => {
  it('recognises a refunded managed invoice so the payer is never suspended', async () => {
    retrieve.mockResolvedValue({ metadata: { managed_request_id: 'r1' } });
    expect(await isManagedCharge(charge('in_1'))).toBe(true);
  });
  it('leaves ordinary subscription refunds to the existing rule', async () => {
    retrieve.mockResolvedValue({ metadata: {} });
    expect(await isManagedCharge(charge('in_2'))).toBe(false);
    expect(await isManagedCharge(charge(null))).toBe(false);
  });
  it('fails safe: if the lookup errors, no account is suspended', async () => {
    retrieve.mockRejectedValue(new Error('network'));
    expect(await isManagedCharge(charge({ id: 'in_3' }))).toBe(true);
  });
  it('records only managed invoices as paid', async () => {
    expect(await recordManagedInvoicePaid({ id: 'in_9', metadata: {} } as unknown as Stripe.Invoice)).toBe(false);
    expect(update).not.toHaveBeenCalled();
    expect(await recordManagedInvoicePaid({ id: 'in_9', metadata: { managed_request_id: 'r1' } } as unknown as Stripe.Invoice)).toBe(true);
    expect(update).toHaveBeenCalled();
  });
});
