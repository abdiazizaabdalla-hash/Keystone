import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { supabaseServer as db } from '@/lib/supabase';
import { checkRateLimit } from '@/lib/rateLimit';
import { syncAllForCoordinator } from '@/lib/managed/relaySync';
import { relayCanReceiveFiles, linkSecret, postSigned, relaySiteUrl, type RelayLink } from '@/lib/managed/relayLink';

// RelayManaged: re-reads the linked Relay account's plan (for example after they subscribe), asking relaytc.com directly.
export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    if (!(await checkRateLimit(`relay-link-refresh:${user.id}`, 30, 3600))) throw new AuthError('Too many requests. Please wait a bit.', 429);
    const link = (user.app_metadata as Record<string, unknown> | undefined)?.relay_link as RelayLink | undefined;
    if (!link?.relayUserId) throw new AuthError('No Relay account is linked yet.', 404);
    const r = await postSigned(`${relaySiteUrl()}/api/managed/relay-link/plan`, { relayUserId: link.relayUserId, managedUserId: user.id }, linkSecret());
    if (!r.ok) throw new AuthError('Could not reach Relay just now. Please try again in a moment.', 502);
    const plan = typeof r.data.plan === 'string' && r.data.plan ? r.data.plan : null;
    const updated: RelayLink = { ...link, plan };
    await db.auth.admin.updateUserById(user.id, { app_metadata: { ...(user.app_metadata || {}), relay_link: updated } });
    // Once the account is paid, bring the coordinator's current managed files across so Relay is populated straight away.
    const synced = relayCanReceiveFiles(plan) ? await syncAllForCoordinator(user.id).catch(() => null) : null;
    return NextResponse.json({ ok: true, plan, email: link.email, sent: synced?.sent ?? 0 });
  } catch (e) { return fail(e, 'relay link refresh'); }
}
