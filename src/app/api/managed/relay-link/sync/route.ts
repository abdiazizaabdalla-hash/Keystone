import { NextRequest, NextResponse } from 'next/server';
import { assertManagedOn, fail } from '@/lib/managed/http';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rateLimit';
import { syncAllForCoordinator } from '@/lib/managed/relaySync';
import type { RelayLink } from '@/lib/managed/relayLink';

// RelayManaged: the linked coordinator sends their current managed transactions to their own Relay workspace.
export async function POST(request: NextRequest) {
  try {
    assertManagedOn();
    const { user } = await getUserFromRequest(request);
    if (!(await checkRateLimit(`relay-link-sync:${user.id}`, 20, 3600))) throw new AuthError('Too many requests. Please wait a bit.', 429);
    const link = (user.app_metadata as Record<string, unknown> | undefined)?.relay_link as RelayLink | undefined;
    if (!link?.relayUserId) throw new AuthError('Link your Relay account first.', 404);
    const r = await syncAllForCoordinator(user.id);
    if (r.failed && !r.sent) throw new AuthError(r.error || 'Could not reach Relay just now.', 502);
    return NextResponse.json({ ok: true, sent: r.sent, failed: r.failed });
  } catch (e) { return fail(e, 'relay link sync'); }
}
