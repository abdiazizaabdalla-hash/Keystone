import { describe, expect, it } from 'vitest';
import { decideRole } from '@/lib/managed/roleRules';

const none = { isAdmin: false, hasCoordinatorRow: false, isWorkspaceAgent: false, isBrokerOwner: false, hasRequests: false };
describe('managed role', () => {
  it('sends a plain Relay account to the apply screen', () => expect(decideRole(none)).toBe('visitor'));
  it('lets an applicant in as a coordinator whatever their status', () => expect(decideRole({ ...none, hasCoordinatorRow: true })).toBe('coordinator'));
  it('treats agents with a workspace and brokerage owners as clients', () => {
    expect(decideRole({ ...none, isWorkspaceAgent: true })).toBe('client');
    expect(decideRole({ ...none, isBrokerOwner: true })).toBe('client');
    expect(decideRole({ ...none, hasRequests: true })).toBe('client');
  });
  it('puts admin first', () => expect(decideRole({ ...none, isAdmin: true, hasCoordinatorRow: true })).toBe('admin'));
});
