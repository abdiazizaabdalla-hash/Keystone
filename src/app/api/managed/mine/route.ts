import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';

// The files this person is part of: handed off (or billed) by them, or assigned to them as coordinator.
export async function GET(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const { data } = await db.from('managed_requests').select('id, number, kind, transaction_id, listing_id, city, state, deal_type, key_date, status, tc_user_id, requested_by, payer_user_id, fee_cents, payout_cents, setup_approved_at, created_at').or(`requested_by.eq.${user.id},payer_user_id.eq.${user.id},tc_user_id.eq.${user.id}`).order('created_at', { ascending: false }).limit(200);
    const rows = data || [];
    // The address is shown once a file exists (the client owns it; the coordinator was added to it).
    const txIds = rows.map((r) => r.transaction_id).filter(Boolean) as string[];
    const lsIds = rows.map((r) => r.listing_id).filter(Boolean) as string[];
    const [{ data: txs }, { data: lss }] = await Promise.all([
      txIds.length ? db.from('transactions').select('id, property_address, closing_date').in('id', txIds) : Promise.resolve({ data: [] as { id: string; property_address: string | null; closing_date: string | null }[] }),
      lsIds.length ? db.from('listings').select('id, property_address').in('id', lsIds) : Promise.resolve({ data: [] as { id: string; property_address: string | null }[] }),
    ]);
    const addr = new Map<string, string | null>([...(txs || []).map((t) => [t.id, t.property_address] as const), ...(lss || []).map((l) => [l.id, l.property_address] as const)]);
    return NextResponse.json({ files: rows.map((r) => { const asTc = r.tc_user_id === user.id; return { id: r.id, number: r.number, kind: r.kind, transactionId: r.transaction_id, listingId: r.listing_id, address: addr.get((r.transaction_id || r.listing_id) as string) ?? null, city: r.city, state: r.state, dealType: r.deal_type, keyDate: r.key_date, status: r.status, role: asTc ? 'coordinator' : 'client', amountCents: asTc ? r.payout_cents : r.fee_cents, hasCoordinator: Boolean(r.tc_user_id), setupApproved: Boolean(r.setup_approved_at) }; }) });
  } catch (e) { return fail(e, 'mine'); }
}
