// Paying up front. A file's fee can be paid in two ways: a deposit when a coordinator accepts and the rest at closing ("split"),
// or all of it at once ("full"). The deposit share is one number for the whole platform, MANAGED_UPFRONT_PERCENT.
// It defaults to 0 so nothing is charged while Stripe is being tested; set it to 30 to go live with the recommended 30% deposit.
export type PaymentOption = 'split' | 'full';
export const isPaymentOption = (v: unknown): v is PaymentOption => v === 'split' || v === 'full';

export function upfrontPercent(raw: string | undefined = process.env.MANAGED_UPFRONT_PERCENT): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.min(100, n) : 0;
}

/** What is due today and what is left for closing. With the percent at 0 (testing) nothing is due up front for either option. */
export function splitFee(feeCents: number, option: PaymentOption, percent: number): { dueNowCents: number; atClosingCents: number } {
  const fee = Math.max(0, Math.round(feeCents));
  if (percent <= 0) return { dueNowCents: 0, atClosingCents: fee };
  const now = option === 'full' ? fee : Math.min(fee, Math.round((fee * percent) / 100));
  return { dueNowCents: now, atClosingCents: fee - now };
}
