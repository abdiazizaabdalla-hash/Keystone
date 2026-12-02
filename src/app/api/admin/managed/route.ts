import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { assignManually, cancelRequest, monthLoads, offerRound, setCoordinatorStatus, setFlags, setPayerPricing, setPricing, settleIfReady } from '@/lib/managed/service';
import { stripeRails } from '@/lib/managed/rails';
import { supabaseServer as db } from '@/lib/supabase';
import { AuthError } from '@/lib/auth';

const cents = (v: unknown) => { const n = Math.round(Number(v)); if (!Number.isFinite(n) || n < 0 || n > 500000) throw new AuthError('Enter an amount between $0 and $5,000.', 422); return n; };

// Admin console data: every file, coordinator and ledger line.
export async function GET(request: NextRequest) {
  try {
    assertManagedOn();
    const { isAdmin } = await getUserFromRequest(request);
    if (!isAdmin) throw new AuthError('Not found', 404);
    const [requests, coordinators, ledger, audit, loads] = await Promise.all([
      db.from('managed_requests').select('*').order('created_at', { ascending: false }).limit(500),
      db.from('managed_coordinators').select('*').order('applied_at', { ascending: false }),
      db.from('managed_ledger').select('*').order('created_at', { ascending: false }).limit(200),
      db.from('managed_audit').select('*').order('at', { ascending: false }).limit(200),
      monthLoads(new Date()),
    ]);
    const ids = [...new Set((coordinators.data || []).map((c) => c.user_id as string))];
    const names: Record<string, { email: string | null; name: string | null }> = {};
    for (const id of ids) { const { data } = await db.auth.admin.getUserById(id); names[id] = { email: data.user?.email ?? null, name: (data.user?.user_metadata?.full_name as string | undefined) ?? null }; }
    return NextResponse.json({ requests: requests.data || [], coordinators: (coordinators.data || []).map((c) => ({ ...c, ...names[c.user_id], load: loads[c.user_id] ?? 0 })), ledger: ledger.data || [], audit: audit.data || [] });
  } catch (e) { return fail(e, 'admin list'); }
}

export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    const { user: admin, isAdmin } = await getUserFromRequest(request);
    if (!isAdmin) throw new AuthError('Not found', 404);
    const who = admin.email || admin.id;
    const b = await request.json().catch(() => ({}));
    switch (b.action) {
      case 'coordinator_status': await setCoordinatorStatus(who, String(b.userId), b.status); break;
      case 'assign': await assignManually(who, String(b.requestId), String(b.tcUserId)); break;
      case 'reoffer': await db.from('managed_offers').delete().eq('request_id', b.requestId).neq('status', 'offered'); await db.from('managed_requests').update({ status: 'submitted' }).eq('id', b.requestId).is('tc_user_id', null); await offerRound(String(b.requestId)); break;
      case 'pricing': await setPricing(who, String(b.requestId), { feeCents: cents(b.feeCents), payoutCents: cents(b.payoutCents), retentionCents: cents(b.retentionCents ?? 0) }); break;
      case 'payer_pricing': await setPayerPricing(who, String(b.payerUserId), { feeCents: cents(b.feeCents), payoutCents: cents(b.payoutCents), retentionCents: cents(b.retentionCents ?? 0) }, typeof b.note === 'string' ? b.note : null); break;
      case 'flags': await setFlags(who, String(b.requestId), { disputed: typeof b.disputed === 'boolean' ? b.disputed : undefined, paused: typeof b.paused === 'boolean' ? b.paused : undefined }); break;
      case 'cancel': await cancelRequest(who, String(b.requestId)); break;
      case 'settle': return NextResponse.json(await settleIfReady(String(b.requestId), stripeRails));
      default: return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e, 'admin action'); }
}
