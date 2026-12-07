import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { coordinatorName } from '@/lib/managed/coordinatorProfile';

// The files this person is part of: handed off (or billed) by them, or assigned to them as coordinator.
export async function GET(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const base = 'id, number, requested_by, kind, transaction_id, listing_id, city, state, deal_type, key_date, status, tc_user_id, requested_by, payer_user_id, fee_cents, payout_cents, setup_approved_at, created_at';
    const pick = (cols: string) => db.from('managed_requests').select(cols).or(`requested_by.eq.${user.id},payer_user_id.eq.${user.id},tc_user_id.eq.${user.id}`).order('created_at', { ascending: false }).limit(200);
    const q = await pick(`${base}, side`);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = ((q.data ?? []) as unknown as Record<string, any>[]);
    // The address is shown once a file exists (the client owns it; the coordinator was added to it).
    const txIds = rows.map((r) => r.transaction_id).filter(Boolean) as string[];
    const lsIds = rows.map((r) => r.listing_id).filter(Boolean) as string[];
    const [{ data: txs }, { data: lss }] = await Promise.all([
      txIds.length ? db.from('transactions').select('id, property_address, closing_date').in('id', txIds) : Promise.resolve({ data: [] as { id: string; property_address: string | null; closing_date: string | null }[] }),
      lsIds.length ? db.from('listings').select('id, property_address').in('id', lsIds) : Promise.resolve({ data: [] as { id: string; property_address: string | null }[] }),
    ]);
    const addr = new Map<string, string | null>([...(txs || []).map((t) => [t.id, t.property_address] as const), ...(lss || []).map((l) => [l.id, l.property_address] as const)]);
    // For files this person coordinates, who handed them off (so a coordinator's Agents page can show each agent's managed files).
    const requesterIds = [...new Set(rows.filter((r) => r.tc_user_id === user.id).map((r) => r.requested_by as string))];
    const clientEmail = new Map<string, string | null>();
    for (const id of requesterIds) { const { data: u } = await db.auth.admin.getUserById(id); clientEmail.set(id, u.user?.email?.toLowerCase() ?? null); }
    // How far along the checklist is, for the hover preview. Counted only for files this person can already open.
    const progress = new Map<string, { done: number; total: number }>();
    const bump = (id: string, completed: boolean) => { const p = progress.get(id) ?? { done: 0, total: 0 }; p.total++; if (completed) p.done++; progress.set(id, p); };
    const [{ data: tt }, { data: lt }] = await Promise.all([
      txIds.length ? db.from('tasks').select('transaction_id, completed').in('transaction_id', txIds).limit(5000) : Promise.resolve({ data: [] as { transaction_id: string; completed: boolean }[] }),
      lsIds.length ? db.from('listing_tasks').select('listing_id, completed').in('listing_id', lsIds).limit(5000) : Promise.resolve({ data: [] as { listing_id: string; completed: boolean }[] }),
    ]);
    for (const t of tt || []) bump(t.transaction_id, Boolean(t.completed));
    for (const t of lt || []) bump(t.listing_id, Boolean(t.completed));
    // The other person on each file, for the tile: the client for a coordinator, the coordinator for a client.
    const otherIds = [...new Set(rows.map((r) => (r.tc_user_id === user.id ? r.requested_by : r.tc_user_id)).filter(Boolean) as string[])];
    const names = new Map<string, string>();
    for (const id of otherIds) { const { data: u } = await db.auth.admin.getUserById(id); names.set(id, coordinatorName(u.user)); }
    return NextResponse.json({ files: rows.map((r) => { const asTc = r.tc_user_id === user.id; return { id: r.id, number: r.number, kind: r.kind, transactionId: r.transaction_id, listingId: r.listing_id, address: addr.get((r.transaction_id || r.listing_id) as string) ?? null, city: r.city, state: r.state, dealType: r.deal_type, keyDate: r.key_date, status: r.status, role: asTc ? 'coordinator' : 'client', amountCents: asTc ? r.payout_cents : r.fee_cents, clientEmail: asTc ? clientEmail.get(r.requested_by as string) ?? null : null, clientId: asTc ? r.requested_by : null, hasCoordinator: Boolean(r.tc_user_id), createdAt: r.created_at, tasks: progress.get((r.transaction_id || r.listing_id) as string) ?? null, side: r.side ?? null, otherName: names.get((asTc ? r.requested_by : r.tc_user_id) as string) ?? null, setupApproved: Boolean(r.setup_approved_at) }; }) });
  } catch (e) { return fail(e, 'mine'); }
}
