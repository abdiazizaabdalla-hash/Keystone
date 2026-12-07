import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { approveSetup, attachFile, confirmClosing, confirmations, requestDifferent, setHold } from '@/lib/managed/service';
import { stripeRails } from '@/lib/managed/rails';
import { supabaseServer } from '@/lib/supabase';
import { coordinatorName } from '@/lib/managed/coordinatorProfile';
import { closingState, autoConfirmDay } from '@/lib/managed/settlement';

// One managed file: its status and closing confirmations (GET), or confirm closing / ask for a different coordinator (POST).
async function visible(id: string, userId: string) {
  const { data: r } = await supabaseServer.from('managed_requests').select('*').eq('id', id).maybeSingle();
  if (!r || ![r.requested_by, r.payer_user_id, r.tc_user_id].includes(userId)) return null;
  return r;
}
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const r = await visible((await params).id, user.id);
    if (!r) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const confs = await confirmations(r.id);
    const { data: payoutRow } = r.tc_user_id === user.id ? await supabaseServer.from('managed_ledger').select('status, settled_at').eq('request_id', r.id).eq('kind', 'payout').maybeSingle() : { data: null };
    const coordinator = confs.find((c) => c.party === 'coordinator');
    const role = r.tc_user_id === user.id ? 'coordinator' : 'client';
    let clientInfo: { id: string; name: string; photoUrl: string | null } | null = null;
    if (role === 'coordinator') { const { data: cu } = await supabaseServer.auth.admin.getUserById(r.requested_by); clientInfo = { id: r.requested_by, name: coordinatorName(cu.user), photoUrl: String(cu.user?.user_metadata?.avatar_url || '') || null }; }
    let coordinatorInfo: { id: string; name: string; photoUrl: string | null; years: number } | null = null;
    if (role === 'client' && r.tc_user_id) {
      const [{ data: c }, { data: tu }] = await Promise.all([supabaseServer.from('managed_coordinators').select('*').eq('user_id', r.tc_user_id).maybeSingle(), supabaseServer.auth.admin.getUserById(r.tc_user_id)]);
      coordinatorInfo = { id: r.tc_user_id, name: coordinatorName(tu.user), photoUrl: (c?.photo_url as string | null) ?? null, years: c?.years_experience ?? 0 };
    }
    return NextResponse.json({
      coordinator: coordinatorInfo, client: clientInfo, closedAt: r.closed_at ?? null, heldAt: r.held_at ?? null, holdNote: r.hold_note ?? null, heldByMe: r.held_by === user.id, place: `${r.city}, ${r.state}`, payoutStatus: (payoutRow?.status as string | undefined) ?? null, id: r.id, number: r.number, status: r.status, kind: r.kind, transactionId: r.transaction_id, listingId: r.listing_id, role, hasFile: Boolean(r.transaction_id || r.listing_id), setupApprovedAt: r.setup_approved_at ?? null, canApprove: [r.requested_by, r.payer_user_id].includes(user.id),
      closing: { state: closingState(confs, { disputed: r.disputed }), confirmations: confs, autoConfirmOn: coordinator ? autoConfirmDay(coordinator.at) : null },
      amounts: role === 'coordinator' ? { payoutCents: r.payout_cents } : { feeCents: r.fee_cents },
    });
  } catch (e) { return fail(e, 'request'); }
}
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const { id } = await params;
    if (!(await visible(id, user.id))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const body = await request.json().catch(() => ({}));
    const { action } = body;
    if (action === 'attach_file') { await attachFile(user, id, String(body.fileId || ''), body.approved === true); return NextResponse.json({ ok: true }); }
    if (action === 'approve_setup') { await approveSetup(user, id); return NextResponse.json({ ok: true }); }
    if (action === 'confirm') return NextResponse.json(await confirmClosing(id, user, stripeRails));
    if (action === 'hold' || action === 'resume') { await setHold(id, user, action === 'hold', body.note); return NextResponse.json({ ok: true }); }
    if (action === 'different') { await requestDifferent(id, user); return NextResponse.json({ status: 'rematching' }); }
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (e) { return fail(e, 'request action'); }
}
