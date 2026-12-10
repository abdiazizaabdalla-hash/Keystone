// The only place Stripe is touched for managed payouts. The rest of the code passes this interface around, so tests use a fake
// and nothing can charge or pay anyone until a real adapter is wired and approved.

export interface PayoutRequest { requestId: string; tcUserId: string; amountCents: number; idempotencyKey: string }
export type PayoutResult =
  | { ok: true; transferId: string }
  | { ok: false; reason: 'tc_not_onboarded' | 'platform_balance_low' | 'payments_off' | 'stripe_error'; message: string };

export interface InvoiceRequest { requestId: string; payerUserId: string; description: string; amountCents: number; idempotencyKey: string }
export type InvoiceResult = { ok: true; invoiceId: string } | { ok: false; message: string };

export interface PaymentRails {
  payCoordinator(r: PayoutRequest): Promise<PayoutResult>;
  invoicePayer(r: InvoiceRequest): Promise<InvoiceResult>;
}

export type SettlementOutcome =
  | { status: 'settled'; transferId: string; invoiceId: string }
  | { status: 'payout_waiting'; reason: string; invoiceId: string | null }
  | { status: 'failed'; message: string };

/** Runs the money step. Invoice first (it is the revenue and safe to retry); then the payout. A coordinator who has not finished
 *  Stripe onboarding is not an error: the payout waits as due and the file still closes. */
export async function runSettlement(rails: PaymentRails, plan: { payoutCents: number; invoiceCents: number; idempotency: { payout: string; invoice: string } }, ctx: { payNow?: boolean; requestId: string; tcUserId: string; payerUserId: string; address: string }): Promise<SettlementOutcome> {
  // A fee paid in full up front leaves nothing to invoice at closing.
  const inv = plan.invoiceCents === 0 ? ({ ok: true, invoiceId: `none:${ctx.requestId}` } as const) : await rails.invoicePayer({ requestId: ctx.requestId, payerUserId: ctx.payerUserId, description: `RelayManaged coordination: ${ctx.address}`, amountCents: plan.invoiceCents, idempotencyKey: plan.idempotency.invoice });
  if (!inv.ok) return { status: 'failed', message: inv.message };
  // Payouts go out every other week: between payout days the money waits as due and is released on the next one.
  if (ctx.payNow === false) return { status: 'payout_waiting', reason: 'scheduled', invoiceId: inv.invoiceId };
  const pay = await rails.payCoordinator({ requestId: ctx.requestId, tcUserId: ctx.tcUserId, amountCents: plan.payoutCents, idempotencyKey: plan.idempotency.payout });
  if (pay.ok) return { status: 'settled', transferId: pay.transferId, invoiceId: inv.invoiceId };
  // Not an error: the payout waits (coordinator has not connected Stripe, or the platform balance has not been funded yet) and the file still closes.
  if (pay.reason === 'tc_not_onboarded' || pay.reason === 'platform_balance_low' || pay.reason === 'payments_off') return { status: 'payout_waiting', reason: pay.message, invoiceId: inv.invoiceId };
  return { status: 'failed', message: pay.message };
}
