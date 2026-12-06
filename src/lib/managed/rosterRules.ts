// Brokerage rosters on RelayManaged. Pure rules, so they are tested directly.
export const MAX_ROSTER = 200;

export function cleanInviteEmail(v: unknown): string | null {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
}

export type RosterAction = 'accept' | 'decline' | 'leave' | 'remove';
export const isRosterAction = (v: unknown): v is RosterAction => v === 'accept' || v === 'decline' || v === 'leave' || v === 'remove';

/** Who may take which action on a roster link. Owners remove; the invited agent accepts, declines or leaves. */
export function allowedActions(link: { status: string; ownerId: string; agentId: string | null; invitedEmail: string }, caller: { id: string; email: string | null }): RosterAction[] {
  if (link.ownerId === caller.id) return link.status === 'pending' || link.status === 'active' ? ['remove'] : [];
  const mine = link.agentId === caller.id || (caller.email !== null && link.invitedEmail.toLowerCase() === caller.email.toLowerCase());
  if (!mine) return [];
  if (link.status === 'pending') return ['accept', 'decline'];
  if (link.status === 'active' && link.agentId === caller.id) return ['leave'];
  return [];
}
