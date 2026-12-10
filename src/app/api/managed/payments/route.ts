import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { stripe } from '@/lib/stripe';
import { railsAllowed, stripeRails } from '@/lib/managed/rails';
import { releaseWaitingPayouts } from '@/lib/managed/service';
import { invoiceSummary, payoutSummary } from '@/lib/managed/payments';
import { isPlatformAdmin } from '@/lib/privileged';

// The caller's money on managed files: what they are paid (as coordinator) and what they are billed (as agent or brokerage).
// Reads our own ledger. Invoice links come from Stripe and are looked up only while managed payments are allowed (test mode).
export async function GET(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const [{ data: asTc }, { data: asClient }, { data: acct }] = await Promise.all([
      db.from('managed_requests').select('id, number, kind, transaction_id, listing_id, city, state, status, payout_cents, retention_cents, closed_at').eq('tc_user_id', user.id).order('created_at', { ascending: false }).limit(200),
      db.from('managed_requests').select('id, number, kind, transaction_id, listing_id, city, state, status, fee_cents, closed_at').or(`requested_by.eq.${user.id},payer_user_id.eq.${user.id}`).order('created_at', { ascending: false }).limit(200),
      db.from('payment_accounts').select('status').eq('tc_user_id', user.id).eq('provider', 'stripe_connect').maybeSingle(),
    ]);
    const connected = acct?.status === 'approved';
    // A coordinator who just connected Stripe gets any waiting payouts released now (idempotent).
    if (connected && railsAllowed().ok) await releaseWaitingPayouts(stripeRails, user.id).catch((e) => console.error('release payouts failed (ignored):', e));

    const ids = [...new Set([...(asTc || []), ...(asClient || [])].map((r) => r.id as string))];
    const { data: ledger } = ids.length ? await db.from('managed_ledger').select('request_id, kind, status, amount_cents, stripe_ref, message, settled_at, paid_at').in('request_id', ids) : { data: [] as { request_id: string; kind: string; status: string; amount_cents: number; stripe_ref: string | null; message: string | null; settled_at: string | null; paid_at: string | null }[] };
    const addrFor = async (rows: { transaction_id: string | null; listing_id: string | null }[]) => {
      const tx = rows.map((r) => r.transaction_id).filter(Boolean) as string[]; const ls = rows.map((r) => r.listing_id).filter(Boolean) as string[];
      const [{ data: t }, { data: l }] = await Promise.all([tx.length ? db.from('transactions').select('id, property_address').in('id', tx) : Promise.resolve({ data: [] as { id: string; property_address: string | null }[] }), ls.length ? db.from('listings').select('id, property_address').in('id', ls) : Promise.resolve({ data: [] as { id: string; property_address: string | null }[] })]);
      return new Map<string, string | null>([...(t || []).map((x) => [x.id, x.property_address] as const), ...(l || []).map((x) => [x.id, x.property_address] as const)]);
    };
    const addr = await addrFor([...(asTc || []), ...(asClient || [])]);
    const label = (r: { transaction_id: string | null; listing_id: string | null; city: string; state: string }) => addr.get((r.transaction_id || r.listing_id) as string) || `${r.city}, ${r.state}`;
    const led = (id: string, kind: string) => (ledger || []).find((l) => l.request_id === id && l.kind === kind);

    const payouts = (asTc || []).map((r) => { const l = led(r.id as string, 'payout'); return { requestId: r.id, number: r.number, label: label(r), status: l?.status ?? (r.status === 'closed' ? 'pending' : 'open'), amountCents: l?.amount_cents ?? Math.max(0, (r.payout_cents as number) - (r.retention_cents as number)), settledAt: l?.settled_at ?? r.closed_at ?? null, message: l?.message ?? null }; });
    const invoices = await Promise.all((asClient || []).map(async (r) => {
      const l = led(r.id as string, 'invoice');
      let url: string | null = null; let paidAt = l?.paid_at ?? null;
      if (l?.stripe_ref && !String(l.stripe_ref).startsWith('manual:') && railsAllowed().ok) {
        try { const inv = await stripe.invoices.retrieve(l.stripe_ref); url = inv.hosted_invoice_url ?? null; if (inv.status === 'paid' && !paidAt) paidAt = new Date().toISOString(); } catch { /* the link is a convenience only */ }
      }
      return { requestId: r.id, number: r.number, label: label(r), status: l?.status ?? (r.status === 'closed' ? 'pending' : 'open'), amountCents: l?.amount_cents ?? r.fee_cents, paidAt, settledAt: l?.settled_at ?? r.closed_at ?? null, url };
    }));

    const inProgressPayout = payouts.filter((p) => p.status === 'open').reduce((n, p) => n + p.amountCents, 0);
    const upcomingFees = invoices.filter((p) => p.status === 'open').reduce((n, p) => n + p.amountCents, 0);
    return NextResponse.json({
      stripe: { connected, status: acct?.status ?? null, mode: railsAllowed().ok ? 'test' : 'off' },
      coordinator: payouts.length > 0 ? { rows: payouts, summary: payoutSummary(payouts.map((p) => ({ kind: 'payout', status: p.status, amount_cents: p.amountCents })), inProgressPayout) } : null,
      client: invoices.length > 0 ? { rows: invoices, summary: invoiceSummary(invoices.map((p) => ({ kind: 'invoice', status: p.status, amount_cents: p.amountCents, paid_at: p.paidAt })), upcomingFees) } : null,
    });
  } catch (e) { return fail(e, 'payments'); }
}

// POST { action: 'release' } sends the caller's waiting payouts now. An administrator may add { all: true } for every coordinator.
export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const body = await request.json().catch(() => ({}));
    if (body.action !== 'release') return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    const allowed = railsAllowed();
    if (!allowed.ok) return NextResponse.json({ error: allowed.message }, { status: 409 });
    const admin = body.all === true && isPlatformAdmin(user);
    const result = await releaseWaitingPayouts(stripeRails, admin ? undefined : user.id, { force: admin });
    return NextResponse.json(result);
  } catch (e) { return fail(e, 'payments release'); }
}
