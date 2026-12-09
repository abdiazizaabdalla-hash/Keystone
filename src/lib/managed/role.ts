import { supabaseServer as db } from '../supabase';
import { getEntitlements } from '../entitlements';
import { getUserPlan } from '../appMetadata';

// What a signed-in person can do on RelayManaged. The login is shared with relaytc.com; THIS decides what they see here.
//   admin       RelayManaged operations
//   coordinator has applied (any status): offers, files, payments; status says whether you approved them
//   client      an agent with a workspace, a brokerage owner, or anyone who already has a managed request: hands files off
//   visitor     a Relay account that has not applied (usually a Relay TC customer): sees only the apply screen
export { decideRole, type ManagedRole } from './roleRules';
import { decideRole, type ManagedRole } from './roleRules';

type U = Parameters<typeof getEntitlements>[0] & { id: string };

export async function loadManagedRole(user: U): Promise<{ role: ManagedRole; coordinatorStatus: string | null; relayPlan: string | null; relayLink: { email: string; plan: string | null; at: string } | null; isBrokerOwner: boolean }> {
  const ent = getEntitlements(user);
  const linked = (user as { app_metadata?: Record<string, unknown> }).app_metadata?.relay_link as { email?: string; plan?: string | null; at?: string } | undefined;
  const relayLink = linked?.email ? { email: linked.email, plan: linked.plan ?? null, at: linked.at || '' } : null;
  // The plan comes from the person's own account, or from the Relay account they linked (relaytc.com is a separate site with its own accounts).
  const plan = getUserPlan(user) ?? relayLink?.plan ?? null;
  const [{ data: coord }, { data: link }, { data: req }] = await Promise.all([
    db.from('managed_coordinators').select('status').eq('user_id', user.id).maybeSingle(),
    db.from('brokerage_links').select('id').eq('owner_user_id', user.id).limit(1),
    db.from('managed_requests').select('id').or(`requested_by.eq.${user.id},payer_user_id.eq.${user.id}`).limit(1),
  ]);
  // A brokerage that signed up on RelayManaged is tagged server-side (app_metadata), so it cannot be self-assigned.
  const isBrokerOwner = Boolean(link?.length) || plan === 'brokerage' || (user as { app_metadata?: Record<string, unknown> }).app_metadata?.managed_account === 'brokerage';
  const role = decideRole({ isAdmin: ent.isAdmin, hasCoordinatorRow: Boolean(coord), isWorkspaceAgent: ent.kind === 'agent_workspace', isBrokerOwner, hasRequests: Boolean(req?.length) });
  return { role, coordinatorStatus: (coord?.status as string | undefined) ?? null, relayPlan: plan, relayLink, isBrokerOwner };
}

/** What you want to know about an applicant who already uses Relay: how long, what plan, how many deals. */
export async function relayHistory(userId: string): Promise<{ plan: string | null; deals: number; closed: number; since: string | null }> {
  const [{ data: u }, { count: deals }, { count: closed }] = await Promise.all([
    db.auth.admin.getUserById(userId),
    db.from('transactions').select('id', { count: 'exact', head: true }).eq('tc_user_id', userId),
    db.from('transactions').select('id', { count: 'exact', head: true }).eq('tc_user_id', userId).eq('status', 'Closed'),
  ]);
  return { plan: getUserPlan(u.user) ?? null, deals: deals ?? 0, closed: closed ?? 0, since: u.user?.created_at ?? null };
}
