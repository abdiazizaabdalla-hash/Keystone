import { supabaseServer } from './supabase';
import { closeLockState, type CloseLockState } from './closedLockCore';

export { CLOSE_GRACE_HOURS, REOPEN_REASON_MIN, LOCKED_MESSAGE, closeLockState, type CloseLockState } from './closedLockCore';

/** Reads the lock for one deal. A database without closed_at (SQL not run yet) means nothing is ever locked. */
export async function dealCloseLock(transactionId: string): Promise<{ state: CloseLockState; locksAt: string | null; status: string | null }> {
  const { data, error } = await supabaseServer.from('transactions').select('status, closed_at').eq('id', transactionId).maybeSingle();
  if (error || !data) return { state: 'open', locksAt: null, status: null };
  return { ...closeLockState(data.status as string, data.closed_at as string | null), status: data.status as string };
}

export async function isDealLocked(transactionId: string): Promise<boolean> {
  return (await dealCloseLock(transactionId)).state === 'locked';
}

export function isMissingClosedAt(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && (error.code === '42703' || error.code === 'PGRST204' || /closed_at/.test(error.message || ''));
}

/**
 * Writes a stage that was reached by ticking or unticking checklist steps, keeping closed_at in step with it
 * (starts the 72-hour clock when the checklist closes the deal, clears it when a step is unticked in time).
 * Before add-closed-lock.sql has run it writes just the stage, as it always did.
 */
export async function writeAutoStatus(transactionId: string, next: string, prev: string | null | undefined): Promise<void> {
  const base: Record<string, unknown> = { status: next, updated_at: new Date().toISOString() };
  const withClock: Record<string, unknown> = { ...base };
  if (next === 'Closed') { if (prev !== 'Closed') withClock.closed_at = new Date().toISOString(); } else withClock.closed_at = null;
  let { error } = await supabaseServer.from('transactions').update(withClock).eq('id', transactionId);
  if (error && isMissingClosedAt(error)) ({ error } = await supabaseServer.from('transactions').update(base).eq('id', transactionId));
  if (error) console.error('Could not save the new stage:', error);
}
