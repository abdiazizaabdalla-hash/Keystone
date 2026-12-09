import { NextRequest, NextResponse } from 'next/server';
import { isManagedBrand } from '@/lib/brand';
import { supabaseServer as db } from '@/lib/supabase';
import { checkRateLimit } from '@/lib/rateLimit';
import { audit } from '@/lib/managed/service';
import { linkSecret, verifyRequest, type RelayLink } from '@/lib/managed/relayLink';

// RelayManaged, called by relaytc.com (not by a browser): a Relay account was linked. Authenticated by the signed timestamp header, a shared-secret token check, not a login.
export async function POST(request: NextRequest) {
  if (!isManagedBrand) return NextResponse.json({ error: 'Not available' }, { status: 404 });
  const ip = (request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  if (!(await checkRateLimit(`relay-link-callback:${ip}`, 60, 3600))) return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
  const raw = await request.text();
  if (!verifyRequest(request.headers.get('x-link-ts'), request.headers.get('x-link-sig'), raw, linkSecret())) return NextResponse.json({ error: 'Not authorised' }, { status: 401 });
  let b: Record<string, unknown> = {};
  try { b = JSON.parse(raw); } catch { return NextResponse.json({ error: 'Bad request' }, { status: 400 }); }
  const managedUserId = String(b.managedUserId || '');
  const relayUserId = String(b.relayUserId || '');
  const email = String(b.relayEmail || '').trim().toLowerCase();
  if (!managedUserId || !relayUserId || !email) return NextResponse.json({ error: 'Missing details' }, { status: 400 });
  const { data } = await db.auth.admin.getUserById(managedUserId);
  if (!data.user) return NextResponse.json({ error: 'Account not found' }, { status: 404 });
  const link: RelayLink = { relayUserId, email, plan: typeof b.plan === 'string' && b.plan ? b.plan : null, at: new Date().toISOString() };
  const { error } = await db.auth.admin.updateUserById(managedUserId, { app_metadata: { ...(data.user.app_metadata || {}), relay_link: link } });
  if (error) return NextResponse.json({ error: 'Could not save the link' }, { status: 500 });
  await audit(data.user.email || managedUserId, 'relay.linked', managedUserId, `relay:${email} plan:${link.plan ?? 'none'}`);
  return NextResponse.json({ ok: true });
}
