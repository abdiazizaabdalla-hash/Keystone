import { NextRequest, NextResponse } from 'next/server';
import { isManagedBrand } from '@/lib/brand';
import { supabaseServer as db } from '@/lib/supabase';
import { checkRateLimit } from '@/lib/rateLimit';
import { getUserPlan } from '@/lib/appMetadata';
import { linkSecret, verifyRequest } from '@/lib/managed/relayLink';

// relaytc.com, called by RelayManaged (not by a browser): the plan of a Relay account that was linked to that RelayManaged account. Shared-secret token check on the signed timestamp header.
export async function POST(request: NextRequest) {
  if (isManagedBrand) return NextResponse.json({ error: 'Not available' }, { status: 404 });
  const ip = (request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  if (!(await checkRateLimit(`relay-link-plan:${ip}`, 120, 3600))) return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
  const raw = await request.text();
  if (!verifyRequest(request.headers.get('x-link-ts'), request.headers.get('x-link-sig'), raw, linkSecret())) return NextResponse.json({ error: 'Not authorised' }, { status: 401 });
  let b: Record<string, unknown> = {};
  try { b = JSON.parse(raw); } catch { return NextResponse.json({ error: 'Bad request' }, { status: 400 }); }
  const { data } = await db.auth.admin.getUserById(String(b.relayUserId || ''));
  const linked = (data.user?.app_metadata as Record<string, unknown> | undefined)?.managed_link as { managedUserId?: string } | undefined;
  if (!data.user || linked?.managedUserId !== String(b.managedUserId || '')) return NextResponse.json({ error: 'Not linked' }, { status: 404 });
  return NextResponse.json({ plan: getUserPlan(data.user) ?? 'free' });
}
