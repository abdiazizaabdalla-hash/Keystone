import type Stripe from 'stripe';
import { stripe } from '../stripe';
import { supabaseServer } from '../supabase';

// Managed invoices are Stripe Invoices on the platform account, so their events arrive on the same webhook as Relay subscriptions.
// Two things must stay true: a paid managed invoice is recorded, and a refund of one NEVER suspends the payer's account
// (the subscription refund rule in the webhook would otherwise treat it as a cancelled plan).

export const MANAGED_INVOICE_KEY = 'managed_request_id';

/** Records that a managed invoice was paid. Returns true when the event belonged to the managed service. */
export async function recordManagedInvoicePaid(invoice: Stripe.Invoice): Promise<boolean> {
  const requestId = invoice.metadata?.[MANAGED_INVOICE_KEY];
  if (!requestId) return false;
  await supabaseServer.from('managed_ledger').update({ paid_at: new Date().toISOString() }).eq('request_id', requestId).eq('kind', 'invoice');
  await supabaseServer.from('managed_audit').insert({ actor: 'stripe', action: 'invoice.paid', target: requestId, detail: invoice.id ?? '' });
  return true;
}

/** True when this charge paid a managed invoice. Fails safe: if the lookup errors, treat it as managed so no account is suspended by mistake. */
export async function isManagedCharge(charge: Stripe.Charge): Promise<boolean> {
  const inv = (charge as unknown as { invoice?: string | { id: string } | null }).invoice;
  const invoiceId = typeof inv === 'string' ? inv : inv?.id;
  if (!invoiceId) return false;
  try {
    const invoice = await stripe.invoices.retrieve(invoiceId);
    return Boolean(invoice.metadata?.[MANAGED_INVOICE_KEY]);
  } catch (error) {
    console.error('Could not look up the invoice for a refunded charge; leaving the account alone:', error);
    return true;
  }
}
