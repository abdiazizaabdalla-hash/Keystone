import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { activeLinkForAgent } from '@/lib/oversight';
import { allowedActions, isRosterAction } from '@/lib/managed/rosterRules';

// The invited agent accepts, declines or leaves; the brokerage removes an agent or cancels an invitation. Everyone else gets 404.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const { id } = await params;
    const b = await request.json().catch(() => ({}));
    if (!isRosterAction(b.action)) return NextResponse.json({ error: 'Choose accept, decline, leave or remove.' }, { status: 422 });
    const { data: l } = await db.from('brokerage_links').select('id, status, owner_user_id, agent_user_id, invited_email').eq('id', id).maybeSingle();
    if (!l) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const allowed = allowedActions({ status: l.status, ownerId: l.owner_user_id, agentId: l.agent_user_id, invitedEmail: l.invited_email }, { id: user.id, email: user.email ?? null });
    if (!allowed.includes(b.action)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const now = new Date().toISOString();
    if (b.action === 'accept') {
      const { data: coord } = await db.from('managed_coordinators').select('user_id').eq('user_id', user.id).maybeSingle();
      if (coord) throw new AuthError('Coordinator accounts cannot join a roster.', 403);
      if (await activeLinkForAgent(user.id)) throw new AuthError('You are already on a roster. Leave it first to join another.', 409);
      const { error } = await db.from('brokerage_links').update({ status: 'active', agent_user_id: user.id, responded_at: now }).eq('id', id).eq('status', 'pending');
      if (error?.code === '23505') throw new AuthError('You are already on a roster. Leave it first to join another.', 409);
      if (error) throw error;
    } else {
      const status = b.action === 'decline' ? 'declined' : b.action === 'leave' ? 'left' : 'removed';
      const { error } = await db.from('brokerage_links').update({ status, ended_at: now, ...(b.action === 'decline' ? { agent_user_id: user.id, responded_at: now } : {}) }).eq('id', id);
      if (error) throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e, 'roster update'); }
}
