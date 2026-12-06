// Money screens for RelayManaged. Pure: the route passes in rows it already loaded, so this is easy to test.

export interface MoneyRow { kind: string; status: string; amount_cents: number; paid_at?: string | null }
export interface MoneySummary { settledCents: number; waitingCents: number; paidCents: number; dueCents: number }

/** Coordinator view: payouts. `settledCents` has been sent to Stripe, `waitingCents` waits for Stripe to be connected. */
export function payoutSummary(rows: MoneyRow[], inProgressCents: number): MoneySummary & { inProgressCents: number } {
  const p = rows.filter((r) => r.kind === 'payout');
  const sum = (s: string) => p.filter((r) => r.status === s).reduce((n, r) => n + r.amount_cents, 0);
  return { settledCents: sum('settled'), waitingCents: sum('waiting'), paidCents: sum('settled'), dueCents: sum('waiting'), inProgressCents };
}

/** Client view: invoices. `settledCents` is billed, `paidCents` is the part Stripe says is paid, `dueCents` the rest. */
export function invoiceSummary(rows: MoneyRow[], upcomingCents: number): MoneySummary & { upcomingCents: number } {
  const inv = rows.filter((r) => r.kind === 'invoice' && r.status === 'settled');
  const billed = inv.reduce((n, r) => n + r.amount_cents, 0);
  const paid = inv.filter((r) => r.paid_at).reduce((n, r) => n + r.amount_cents, 0);
  return { settledCents: billed, waitingCents: 0, paidCents: paid, dueCents: billed - paid, upcomingCents };
}

export type PayoutLabel = { text: string; tone: 'done' | 'waiting' | 'action' | 'problem' };
export function payoutLabel(status: string): PayoutLabel {
  if (status === 'settled') return { text: 'Sent to your Stripe account', tone: 'done' };
  if (status === 'waiting') return { text: 'Waiting: connect Stripe to receive it', tone: 'action' };
  if (status === 'failed') return { text: 'Failed. RelayManaged will retry', tone: 'problem' };
  return { text: 'Processing', tone: 'waiting' };
}
export function invoiceLabel(status: string, paidAt?: string | null): PayoutLabel {
  if (status !== 'settled') return { text: 'Processing', tone: 'waiting' };
  return paidAt ? { text: 'Paid', tone: 'done' } : { text: 'Due within 14 days', tone: 'action' };
}
