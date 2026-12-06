import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { stripe } from '@/lib/stripe';
import { railsAllowed } from '@/lib/managed/rails';
import { audit } from '@/lib/managed/service';
import { dueDate, invoiceNumber, invoiceState } from '@/lib/managed/invoice';
import { isPlatformAdmin } from '@/lib/privileged';

// One RelayManaged invoice (id = the managed request). Only the person billed, or who handed the file off, can read it.
async function load(id: string, userId: string) {
  const { data: r } = await db.from('managed_requests').select('*').eq('id', id).maybeSingle();
  if (!r || ![r.requested_by, r.payer_user_id].includes(userId)) return null;
  const { data: l } = await db.from('managed_ledger').select('*').eq('request_id', id).eq('kind', 'invoice').maybeSingle();
  return l ? { r, l } : { r, l: null };
}
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const found = await load((await params).id, user.id);
    if (!found) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const { r, l } = found;
    if (!l || l.status !== 'settled') return NextResponse.json({ error: 'This invoice is created when the file closes.' }, { status: 404 });
    const [{ data: payer }, { data: tx }, { data: ls }] = await Promise.all([
      db.auth.admin.getUserById(r.payer_user_id),
      r.transaction_id ? db.from('transactions').select('property_address').eq('id', r.transaction_id).maybeSingle() : Promise.resolve({ data: null }),
      r.listing_id ? db.from('listings').select('property_address').eq('id', r.listing_id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    let url: string | null = null; let paidAt: string | null = l.paid_at ?? null;
    if (l.stripe_ref && !String(l.stripe_ref).startsWith('manual:') && railsAllowed().ok) {
      try { const inv = await stripe.invoices.retrieve(l.stripe_ref); url = inv.hosted_invoice_url ?? null; if (inv.status === 'paid' && !paidAt) paidAt = new Date().toISOString(); } catch { /* the link is a convenience only */ }
    }
    const { data: dep } = await db.from('managed_ledger').select('amount_cents').eq('request_id', r.id).eq('kind', 'deposit').eq('status', 'settled').maybeSingle();
    const issued = (l.settled_at as string) || (r.closed_at as string) || new Date().toISOString();
    const due = dueDate(issued);
    const meta = (payer.user?.user_metadata || {}) as Record<string, unknown>;
    return NextResponse.json({
      requestId: r.id, number: invoiceNumber(r.number), fileNumber: r.number, issuedAt: issued, dueOn: due, state: invoiceState(paidAt, due), paidAt, amountCents: l.amount_cents, depositCents: Number(dep?.amount_cents ?? 0), totalCents: r.fee_cents,
      billTo: { name: String(meta.full_name || '') || payer.user?.email || '', email: payer.user?.email ?? '' },
      description: `RelayManaged coordination: ${(tx as { property_address?: string } | null)?.property_address || (ls as { property_address?: string } | null)?.property_address || `${r.city}, ${r.state}`}`,
      onlinePayment: Boolean(url), payUrl: url,
    });
  } catch (e) { return fail(e, 'invoice'); }
}
// An administrator can record a payment that came in outside Stripe (a check or bank transfer).
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    if (!isPlatformAdmin(user)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    if (body.action !== 'mark_paid') return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    const { data: r } = await db.from('managed_requests').select('number').eq('id', id).maybeSingle();
    const { error } = await db.from('managed_ledger').update({ paid_at: new Date().toISOString() }).eq('request_id', id).eq('kind', 'invoice').eq('status', 'settled');
    if (error) throw error;
    await audit(user.email || user.id, 'invoice.marked_paid', r?.number || id, 'recorded outside Stripe');
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e, 'invoice action'); }
}
