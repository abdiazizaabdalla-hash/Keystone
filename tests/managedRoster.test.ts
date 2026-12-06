import { describe, expect, it } from 'vitest';
import { allowedActions, cleanInviteEmail, isRosterAction } from '../src/lib/managed/rosterRules';

const link = (o: Partial<{ status: string; ownerId: string; agentId: string | null; invitedEmail: string }> = {}) => ({ status: 'pending', ownerId: 'o', agentId: null, invitedEmail: 'a@x.com', ...o });

describe('roster rules', () => {
  it('cleans invitation emails', () => {
    expect(cleanInviteEmail('  Agent@Example.com ')).toBe('agent@example.com');
    for (const v of ['', 'nope', 'a@b', 5, null]) expect(cleanInviteEmail(v)).toBeNull();
  });
  it('only knows four actions', () => {
    expect(isRosterAction('accept')).toBe(true);
    expect(isRosterAction('delete')).toBe(false);
  });
  it('owner can only remove open links', () => {
    expect(allowedActions(link(), { id: 'o', email: null })).toEqual(['remove']);
    expect(allowedActions(link({ status: 'declined' }), { id: 'o', email: null })).toEqual([]);
  });
  it('the invited agent accepts or declines by email, and leaves once active', () => {
    expect(allowedActions(link(), { id: 'u', email: 'A@x.com' })).toEqual(['accept', 'decline']);
    expect(allowedActions(link({ status: 'active', agentId: 'u' }), { id: 'u', email: 'a@x.com' })).toEqual(['leave']);
  });
  it('strangers get nothing', () => {
    expect(allowedActions(link(), { id: 'z', email: 'z@x.com' })).toEqual([]);
    expect(allowedActions(link({ status: 'active', agentId: 'u' }), { id: 'z', email: 'z@x.com' })).toEqual([]);
  });
});
