import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { coordinatorName } from '@/lib/managed/coordinatorProfile';

// A coordinator's profile for the agent or brokerage they are matched with (or the coordinator themselves). Nobody else can read it.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const { id } = await params;
    if (id !== user.id) {
      const { data: link } = await db.from('managed_requests').select('id').eq('tc_user_id', id).neq('status', 'cancelled').or(`requested_by.eq.${user.id},payer_user_id.eq.${user.id}`).limit(1);
      if (!link?.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    const { data: c } = await db.from('managed_coordinators').select('*').eq('user_id', id).maybeSingle();
    if (!c) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const [{ data: u }, { count }] = await Promise.all([
      db.auth.admin.getUserById(id),
      db.from('managed_requests').select('id', { count: 'exact', head: true }).eq('tc_user_id', id).eq('status', 'closed'),
    ]);
    return NextResponse.json({
      id, name: coordinatorName(u.user), photoUrl: (c.photo_url as string | null) ?? null, years: c.years_experience ?? 0, states: c.states ?? [], dealTypes: c.deal_types ?? [],
      bio: c.bio ?? '', business: c.business_name ?? '', website: c.website ?? '', since: c.activated_at ?? null, filesClosed: count ?? 0,
    });
  } catch (e) { return fail(e, 'coordinator profile'); }
}
