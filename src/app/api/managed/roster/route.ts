import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { loadManagedRole } from '@/lib/managed/role';
import { cleanInviteEmail, MAX_ROSTER } from '@/lib/managed/rosterRules';
import { pendingInvitesFor, activeLinkForAgent, agentLabels } from '@/lib/oversight';
import { sendBrokerageEmail } from '@/lib/oversightServer';
import { checkRateLimit } from '@/lib/rateLimit';

// A brokerage's roster on RelayManaged. The owner invites agents by email; an agent accepts, and from then the brokerage is billed for the agent's hand-offs.
// GET returns both sides for the caller: the roster they own (if any) and the brokerage invitations or membership they have as an agent.
export async function GET(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const role = await loadManagedRole(user);
    let owner = null;
    if (role.isBrokerOwner) {
      const { data } = await db.from('brokerage_links').select('id, status, invited_email, invited_at, responded_at, agent_user_id').eq('owner_user_id', user.id).in('status', ['pending', 'active']).order('invited_at', { ascending: true });
      const labels = await agentLabels((data ?? []).map((l) => l.agent_user_id as string | null).filter((x): x is string => Boolean(x)));
      owner = (data ?? []).map((l) => ({ id: l.id, status: l.status, email: l.invited_email, name: (l.agent_user_id && labels.get(l.agent_user_id as string)?.name) || l.invited_email, invitedAt: l.invited_at, joinedAt: l.responded_at }));
    }
    const [current, invites] = await Promise.all([activeLinkForAgent(user.id), pendingInvitesFor(user.id, user.email)]);
    const ids = [...(current ? [current.owner_user_id] : []), ...invites.map((i) => i.owner_user_id)];
    const labels = await agentLabels(ids);
    const nm = (id: string) => labels.get(id)?.name ?? 'A brokerage';
    return NextResponse.json({
      isBrokerOwner: role.isBrokerOwner, roster: owner,
      current: current ? { id: current.id, ownerName: nm(current.owner_user_id) } : null,
      invites: invites.map((i) => ({ id: i.id, ownerName: nm(i.owner_user_id), invitedAt: i.invited_at })),
    });
  } catch (e) { return fail(e, 'roster'); }
}

export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const role = await loadManagedRole(user);
    if (!role.isBrokerOwner) throw new AuthError('Only a brokerage can invite agents.', 403);
    if (!(await checkRateLimit(`managed-roster:${user.id}`, 30, 3600))) throw new AuthError('Too many invitations. Try again later.', 429);
    const b = await request.json().catch(() => ({}));
    const email = cleanInviteEmail(b.email);
    if (!email) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 422 });
    if (email === (user.email ?? '').toLowerCase()) return NextResponse.json({ error: 'You cannot invite yourself.' }, { status: 422 });
    const { count } = await db.from('brokerage_links').select('id', { count: 'exact', head: true }).eq('owner_user_id', user.id).in('status', ['pending', 'active']);
    if ((count ?? 0) >= MAX_ROSTER) return NextResponse.json({ error: `A roster holds up to ${MAX_ROSTER} agents and invitations.` }, { status: 422 });
    const { data, error } = await db.from('brokerage_links').insert({ owner_user_id: user.id, invited_email: email, status: 'pending' }).select('id, status, invited_email, invited_at').single();
    if (error?.code === '23505') return NextResponse.json({ error: 'That person is already invited or on your roster.' }, { status: 409 });
    if (error) throw error;
    const label = (typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) || user.email || 'A brokerage';
    const delivery = await sendBrokerageEmail({
      outboxOwnerId: user.id, fromLabel: label, to: { email }, source: 'managed_roster_invite',
      subject: `${label} invited you to RelayManaged`,
      paragraphs: [`${label} added you to their roster on RelayManaged.`, 'You hand a contract to a vetted coordinator and your brokerage covers the fee when the file closes. Create your account, or sign in if you have one, and accept the invitation on your Roster page.'],
      path: `/auth?mode=signup&as=agent&email=${encodeURIComponent(email)}`, linkLabel: 'Accept your invitation',
    });
    return NextResponse.json({ ...data, delivery }, { status: 201 });
  } catch (e) { return fail(e, 'roster invite'); }
}
