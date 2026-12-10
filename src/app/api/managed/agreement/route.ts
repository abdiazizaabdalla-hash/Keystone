import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { AGREEMENT_TITLE, AGREEMENT_VERSION, KEY_TERMS, SECTIONS, cleanSignedName, cleanLicense, isCurrentSignature } from '@/lib/managed/agreement';
import { readSignature, recordSignature } from '@/lib/managed/agreementStore';

const ip = (r: NextRequest) => (r.headers.get('x-forwarded-for') || '').split(',')[0].trim() || r.headers.get('x-real-ip') || 'unknown';

// The coordinator agreement: GET returns the text and whether the caller has signed the current version; POST signs it (typed full name).
export async function GET(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const signed = await readSignature(user.id);
    return NextResponse.json({ title: AGREEMENT_TITLE, version: AGREEMENT_VERSION, keyTerms: KEY_TERMS, sections: SECTIONS, signed: signed ? { name: signed.name, at: signed.at, version: signed.version, license: signed.license ?? null } : null, current: isCurrentSignature(signed) });
  } catch (e) { return fail(e, 'agreement'); }
}
export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    const b = await request.json().catch(() => ({}));
    const { data: c } = await db.from('managed_coordinators').select('status').eq('user_id', user.id).maybeSingle();
    if (!c || (c.status !== 'active' && c.status !== 'paused')) return NextResponse.json({ error: 'You can sign once you are approved.' }, { status: 403 });
    if (b.agree !== true) return NextResponse.json({ error: 'Tick the box to accept.' }, { status: 422 });
    const name = cleanSignedName(b.name);
    if (!name) return NextResponse.json({ error: 'Type your full name (first and last).' }, { status: 422 });
    const licensed = b.licensed === true;
    const license = licensed ? cleanLicense(b.license) : null;
    if (licensed && !license) return NextResponse.json({ error: 'Enter your licence state, licence number and sponsoring brokerage (type independent if you have none).' }, { status: 422 });
    if (b.licensed !== true && b.licensed !== false) return NextResponse.json({ error: 'Tell us whether you hold a real estate licence.' }, { status: 422 });
    const s = await recordSignature(user.id, user.email, name, ip(request), licensed, license);
    // Taking files is standard once the agreement is signed: nothing for the coordinator to switch on.
    await db.from('managed_coordinators').update({ available: true }).eq('user_id', user.id).eq('status', 'active');
    return NextResponse.json({ ok: true, signed: { name: s.name, at: s.at, version: s.version } });
  } catch (e) { return fail(e, 'agreement sign'); }
}
