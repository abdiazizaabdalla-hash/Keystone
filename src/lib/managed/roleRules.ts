// What a signed-in person can do on RelayManaged. The login is shared with relaytc.com; this decides what they see here.
//   admin       RelayManaged operations
//   coordinator has applied (any status): offers, files, payments; the status says whether you approved them
//   client      an agent with a workspace, a brokerage owner, or anyone who already has a managed request: hands files off
//   visitor     a Relay account that has not applied (usually a Relay TC customer): sees only the apply screen
/** A coordinator can start their own deals on RelayManaged only while they pay for Relay (a plan on their account). Otherwise they receive files. */
export function hasRelaySubscription(plan: string | null | undefined): boolean {
  const p = (plan || '').trim().toLowerCase();
  return p !== '' && !['free', 'none', 'trial', 'expired', 'canceled', 'cancelled'].includes(p);
}
export type ManagedRole = 'admin' | 'coordinator' | 'client' | 'visitor';

export function decideRole(f: { isAdmin: boolean; hasCoordinatorRow: boolean; isWorkspaceAgent: boolean; isBrokerOwner: boolean; hasRequests: boolean }): ManagedRole {
  if (f.isAdmin) return 'admin';
  if (f.hasCoordinatorRow) return 'coordinator';
  if (f.isWorkspaceAgent || f.isBrokerOwner || f.hasRequests) return 'client';
  return 'visitor';
}

