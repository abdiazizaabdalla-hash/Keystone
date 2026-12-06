import { stripe } from '../stripe';
import { supabaseServer } from '../supabase';
import { ensureStripeCustomerId } from '../stripeCustomerEnsure';
import type { PaymentRails } from './payouts';

// The real payment rails, on Relay's shared Stripe account. Two guards keep this from moving real money by accident:
//   1. It refuses to run unless STRIPE_SECRET_KEY is a TEST key, until MANAGED_STRIPE_LIVE=1 is set on purpose.
//   2. Every call carries an idempotency key, so a retry returns the first result instead of paying or invoicing twice.
// Payouts are Stripe Transfers from the platform balance to the coordinator's connected account (payment_accounts, the same
// connection a coordinator already makes for relaytc.com invoices). The payer is billed with a normal Stripe Invoice on the platform.

export function railsAllowed(): { ok: true } | { ok: false; message: string } {
  const key = process.env.STRIPE_SECRET_KEY || '';
  if (!key || key.includes('placeholder')) return { ok: false, message: 'Stripe is not configured here.' };
  if (!key.startsWith('sk_test_') && process.env.MANAGED_STRIPE_LIVE !== '1') return { ok: false, message: 'Managed payouts are limited to Stripe test mode until they are approved for live use.' };
  return { ok: true };
}

export const stripeRails: PaymentRails = {
  async invoicePayer(r) {
    // With Stripe off, the invoice still exists on RelayManaged (it is shown on the invoice page); online payment opens when payments go live.
    if (!railsAllowed().ok) return { ok: true, invoiceId: `manual:${r.requestId}` };
    try {
      const { data: u } = await supabaseServer.auth.admin.getUserById(r.payerUserId);
      if (!u.user) return { ok: false, message: 'Payer account not found.' };
      const customer = await ensureStripeCustomerId({ id: u.user.id, email: u.user.email });
      await stripe.invoiceItems.create({ customer, amount: r.amountCents, currency: 'usd', description: r.description, metadata: { managed_request_id: r.requestId } }, { idempotencyKey: `${r.idempotencyKey}:item` });
      const invoice = await stripe.invoices.create({ customer, collection_method: 'send_invoice', days_until_due: 14, auto_advance: true, pending_invoice_items_behavior: 'include', description: r.description, metadata: { managed_request_id: r.requestId } }, { idempotencyKey: r.idempotencyKey });
      const finalized = invoice.id ? await stripe.invoices.finalizeInvoice(invoice.id!) : invoice;
      return { ok: true, invoiceId: finalized.id! };
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : 'Stripe invoice failed' };
    }
  },
  async payCoordinator(r) {
    const allowed = railsAllowed();
    if (!allowed.ok) return { ok: false, reason: 'payments_off', message: 'Payouts open when RelayManaged payments go live.' };
    try {
      const { data: acct } = await supabaseServer.from('payment_accounts').select('connected_account_id, status').eq('tc_user_id', r.tcUserId).eq('provider', 'stripe_connect').maybeSingle();
      if (!acct || acct.status !== 'approved') return { ok: false, reason: 'tc_not_onboarded', message: 'The coordinator has not finished connecting Stripe.' };
      // A transfer is paid from the platform's available Stripe balance. If it is short, wait instead of failing: an administrator funds the balance and the payout is released.
      const bal = await stripe.balance.retrieve();
      const available = bal.available.filter((b) => b.currency === 'usd').reduce((n, b) => n + b.amount, 0);
      if (available < r.amountCents) return { ok: false, reason: 'platform_balance_low', message: 'Waiting for the payout balance to be funded.' };
      const t = await stripe.transfers.create({ amount: r.amountCents, currency: 'usd', destination: acct.connected_account_id as string, transfer_group: `managed:${r.requestId}`, metadata: { managed_request_id: r.requestId } }, { idempotencyKey: r.idempotencyKey });
      return { ok: true, transferId: t.id };
    } catch (e) {
      return { ok: false, reason: 'stripe_error', message: e instanceof Error ? e.message : 'Stripe transfer failed' };
    }
  },
};
