import { NextRequest, NextResponse } from 'next/server';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { checkRateLimit } from '@/lib/rateLimit';
import { isManagedBrand } from '@/lib/brand';
import { getUserPlan } from '@/lib/appMetadata';
import { fail } from '@/lib/managed/http';
import { linkSecret, managedSiteUrl, postSigned, verifyStartToken } from '@/lib/managed/relayLink';

// relaytc.com: the signed-in Relay user confirms they want to link the RelayManaged account named in the signed token.
export async function POST(request: NextRequest) {
  try {
    if (isManagedBrand || !linkSecret()) throw new AuthError('Not available', 404);
    const { user } = await getUserFromRequest(request);
    if (!user.email) throw new AuthError('Your account needs an email address first.', 400);
    if (!(await checkRateLimit(`relay-link-confirm:${user.id}`, 20, 3600))) throw new AuthError('Too many requests. Please wait a bit.', 429);
    const b = await request.json().catch(() => ({}));
    const t = verifyStartToken(String(b.token || ''), linkSecret());
    if (!t) throw new AuthError('This link has expired. Go back to RelayManaged and choose Link my Relay account again.', 400);
    const plan = getUserPlan(user) ?? 'free';
    const r = await postSigned(`${managedSiteUrl()}/api/managed/relay-link/callback`, { managedUserId: t.managedUserId, relayUserId: user.id, relayEmail: user.email, plan }, linkSecret());
    if (!r.ok) throw new AuthError('Could not reach RelayManaged just now. Please try again in a moment.', 502);
    const { data } = await db.auth.admin.getUserById(user.id);
    await db.auth.admin.updateUserById(user.id, { app_metadata: { ...(data.user?.app_metadata || {}), managed_link: { managedUserId: t.managedUserId, email: t.email, at: new Date().toISOString() } } });
    return NextResponse.json({ ok: true, plan, managedEmail: t.email });
  } catch (e) { return fail(e, 'relay link confirm'); }
}
