// Coordinator payouts go out every other week, on the same weekday. Anything confirmed complete before a payout day is paid on it.
// The first payout day is MANAGED_PAYOUT_ANCHOR (a Friday); the rest follow every 14 days. Pure, so it is tested.
export const PAYOUT_EVERY_DAYS = 14;
export const DEFAULT_PAYOUT_ANCHOR = '2026-12-18';
const DAY_MS = 86_400_000;

export const payoutAnchor = () => (/^\d{4}-\d{2}-\d{2}$/.test(process.env.MANAGED_PAYOUT_ANCHOR || '') ? (process.env.MANAGED_PAYOUT_ANCHOR as string) : DEFAULT_PAYOUT_ANCHOR);
const dayNum = (d: Date | string) => Math.floor(Date.parse(`${(typeof d === 'string' ? d : d.toISOString()).slice(0, 10)}T00:00:00Z`) / DAY_MS);

export function isPayoutDay(date: Date | string, anchor = payoutAnchor()): boolean {
  const diff = dayNum(date) - dayNum(anchor);
  return diff >= 0 && diff % PAYOUT_EVERY_DAYS === 0;
}

/** The first payout day on or after the given date, as YYYY-MM-DD. */
export function nextPayoutDay(from: Date | string, anchor = payoutAnchor()): string {
  const diff = dayNum(from) - dayNum(anchor);
  const n = diff <= 0 ? 0 : Math.ceil(diff / PAYOUT_EVERY_DAYS);
  return new Date((dayNum(anchor) + n * PAYOUT_EVERY_DAYS) * DAY_MS).toISOString().slice(0, 10);
}
