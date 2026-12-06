import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { coordinatorName } from '@/lib/managed/coordinatorProfile';

// The agent or brokerage behind a file, for the coordinator working it. Readable only by a coordinator who has (or had) a file with them.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const { id } = await params;
    const { data: reqs } = await db.from('managed_requests').select('id, number, kind, city, state, deal_type, status, transaction_id, listing_id, payer_type, created_at').eq('tc_user_id', user.id).neq('status', 'cancelled').or(`requested_by.eq.${id},payer_user_id.eq.${id}`).order('created_at', { ascending: false }).limit(100);
    if (!reqs?.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const { data: u } = await db.auth.admin.getUserById(id);
    const meta = (u.user?.user_metadata || {}) as Record<string, unknown>;
    const brokerageName = String(meta.brokerage || meta.company || meta.business_name || '').trim();
    return NextResponse.json({
      id, name: coordinatorName(u.user), photoUrl: String(meta.avatar_url || '') || null, email: u.user?.email ?? '', phone: String(meta.phone || '').trim(), brokerage: brokerageName,
      kind: reqs.some((r) => r.payer_type === 'brokerage') ? 'Brokerage' : 'Agent',
      since: reqs[reqs.length - 1].created_at, filesTogether: reqs.length, closedTogether: reqs.filter((r) => r.status === 'closed').length,
      files: reqs.slice(0, 20).map((r) => ({ id: r.id, number: r.number, kind: r.kind, label: `${r.city}, ${r.state}`, dealType: r.deal_type, status: r.status, transactionId: r.transaction_id, listingId: r.listing_id })),
    });
  } catch (e) { return fail(e, 'client profile'); }
}
