// What happens after a file closes, in words both sides can follow. Pure so it is tested.
export const PAYOUT_WINDOW_HOURS = 24;
export function payoutReleaseBy(closedAt: string | null | undefined, hours = PAYOUT_WINDOW_HOURS): string | null {
  if (!closedAt) return null;
  const t = new Date(closedAt).getTime();
  return Number.isNaN(t) ? null : new Date(t + hours * 3_600_000).toISOString();
}
export type PayoutPhase = 'sent' | 'connect' | 'queued';
/** sent = already transferred; connect = the coordinator must finish Stripe first; queued = released within the window. */
export function payoutPhase(ledgerStatus: string | null | undefined, stripeConnected: boolean): PayoutPhase {
  if (ledgerStatus === 'settled') return 'sent';
  return stripeConnected ? 'queued' : 'connect';
}
