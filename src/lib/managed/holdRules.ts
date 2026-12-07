// Putting a file on hold. Either side of a matched file can do it (a deal is delayed, a buyer is deciding); money stops while it is on hold.
export const HOLDABLE = ['assigned', 'in_progress', 'awaiting_confirmation'] as const;
export const canHold = (status: string) => (HOLDABLE as readonly string[]).includes(status);
export const cleanHoldNote = (v: unknown): string => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, 200) : '');

/** Who is the caller on this file? Pure, so the rule is tested without a database. */
export function holdParty(r: { tc_user_id: string | null; requested_by: string; payer_user_id: string }, userId: string): 'coordinator' | 'client' | null {
  if (r.tc_user_id === userId) return 'coordinator';
  return r.requested_by === userId || r.payer_user_id === userId ? 'client' : null;
}
