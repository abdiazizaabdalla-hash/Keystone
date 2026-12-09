import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rateLimit';
import { linkSecret, relaySiteUrl, signStartToken } from '@/lib/managed/relayLink';

// RelayManaged: the signed-in person asks for a link that takes them to relaytc.com to connect their Relay account.
export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    if (!linkSecret()) throw new AuthError('Linking is not switched on yet.', 503);
    const { user } = await getUserFromRequest(request);
    if (!user.email) throw new AuthError('Your account needs an email address first.', 400);
    if (!(await checkRateLimit(`relay-link-start:${user.id}`, 20, 3600))) throw new AuthError('Too many requests. Please wait a bit.', 429);
    const token = signStartToken({ managedUserId: user.id, email: user.email, name: String(user.user_metadata?.full_name || '') }, linkSecret());
    return NextResponse.json({ url: `${relaySiteUrl()}/link-managed?t=${encodeURIComponent(token)}` });
  } catch (e) { return fail(e, 'relay link start'); }
}
