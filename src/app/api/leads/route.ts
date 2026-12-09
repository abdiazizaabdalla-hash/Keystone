import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { checkRateLimit } from '@/lib/rateLimit';
import { notifyNewLead, confirmLeadToApplicant } from '@/lib/leadNotification';
import { formatPhoneNumber } from '@/lib/formatPhone';
import { validate, type LeadKind } from '@/lib/managed-site/leads';

// The RelayManaged Careers and Contact forms. Public by design (visitors have no account), so it is strict: only the managed site answers,
// input is validated by the same rules the form uses, a hidden field catches bots, and each address is limited to a few submissions an hour.
// Success always looks the same, so the form cannot be used to find out who has already written in.
const ip = (r: NextRequest) => (r.headers.get('x-forwarded-for') || '').split(',')[0].trim() || r.headers.get('x-real-ip') || 'unknown';

export async function POST(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_BRAND !== 'managed') return NextResponse.json({ error: 'Not found' }, { status: 404 });
  try {
    const body = await request.json().catch(() => null) as { kind?: unknown; data?: Record<string, unknown> } | null;
    const kind = body?.kind === 'coordinator' || body?.kind === 'consultation' ? (body.kind as LeadKind) : null;
    const data = body?.data && typeof body.data === 'object' ? body.data : null;
    if (!kind || !data) return NextResponse.json({ error: 'Please fill in the form.' }, { status: 400 });
    if (typeof data.website_hp === 'string' && data.website_hp.trim()) return NextResponse.json({ ok: true }); // bot trap
    const errors = validate(kind, data);
    if (Object.keys(errors).length) return NextResponse.json({ error: 'Please check the highlighted fields.', errors }, { status: 422 });
    if (!(await checkRateLimit(`lead:ip:${ip(request)}`, 5, 3600))) return NextResponse.json({ error: 'Too many submissions. Please try again later.' }, { status: 429 });
    const email = String(data.email).trim().toLowerCase();
    if (!(await checkRateLimit(`lead:email:${email}`, 3, 3600))) return NextResponse.json({ ok: true });
    // keep only text fields, trimmed and capped, so nothing unexpected is stored
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(data)) if (typeof v === 'string' || typeof v === 'number') clean[k.slice(0, 40)] = String(v).trim().slice(0, 3000);
    delete clean.website_hp;
    if (clean.phone) clean.phone = formatPhoneNumber(clean.phone);
    const { error } = await supabaseServer.from('managed_leads').insert({ kind, name: String(data.name).trim().slice(0, 200), email, phone: clean.phone || null, role: typeof data.role === 'string' ? data.role.slice(0, 40) : null, data: clean });
    if (error) throw error;
    await notifyNewLead({ kind, name: String(data.name).trim().slice(0, 200), email, fields: clean });
    await confirmLeadToApplicant({ kind, name: String(data.name).trim().slice(0, 200), email });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Lead form failed:', error);
    return NextResponse.json({ error: 'Something went wrong. Please try again, or email us.' }, { status: 500 });
  }
}
