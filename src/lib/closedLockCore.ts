// Closed-deal lock rules that are safe to import in the browser (no database access). Server checks live in closedLock.ts.
export const CLOSE_GRACE_HOURS = 72;
export const REOPEN_REASON_MIN = 5;
export const LOCKED_MESSAGE = 'This deal is closed and locked. Reopen it with a reason to change it. You can still add documents and notes.';

export type CloseLockState = 'open' | 'grace' | 'locked';

export function closeLockState(status: string | null | undefined, closedAt: string | null | undefined, now: Date = new Date()): { state: CloseLockState; locksAt: string | null } {
  if (status !== 'Closed' || !closedAt) return { state: 'open', locksAt: null };
  const closed = new Date(closedAt).getTime();
  if (!Number.isFinite(closed)) return { state: 'open', locksAt: null };
  const locksAtMs = closed + CLOSE_GRACE_HOURS * 3600 * 1000;
  return { state: now.getTime() >= locksAtMs ? 'locked' : 'grace', locksAt: new Date(locksAtMs).toISOString() };
}

