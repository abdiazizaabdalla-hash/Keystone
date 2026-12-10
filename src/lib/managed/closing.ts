// What happens after a file is complete, in words both sides can follow. Pure so it is tested.
import { nextPayoutDay } from './payoutSchedule';
/** The payout day (YYYY-MM-DD) on which a file confirmed complete at this time is paid. Payouts run every other week. */
export function payoutReleaseBy(closedAt: string | null | undefined): string | null {
  if (!closedAt) return null;
  const t = new Date(closedAt).getTime();
  return Number.isNaN(t) ? null : nextPayoutDay(new Date(t));
}
export type PayoutPhase = 'sent' | 'connect' | 'queued';
/** sent = already transferred; connect = the coordinator must finish Stripe first; queued = released within the window. */
export function payoutPhase(ledgerStatus: string | null | undefined, stripeConnected: boolean): PayoutPhase {
  if (ledgerStatus === 'settled') return 'sent';
  return stripeConnected ? 'queued' : 'connect';
}
