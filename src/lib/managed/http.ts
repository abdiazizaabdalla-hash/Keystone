import { NextResponse } from 'next/server';
import { AuthError } from '../auth';
import { isFeatureOn, FEATURE_OFF_MESSAGE } from '../features';
import { getEntitlements } from '../entitlements';

/** Every managed route calls this first: with the feature off the route answers a plain 404 and nothing else runs. */
export function assertManagedOn() {
  if (!isFeatureOn('managed')) throw new AuthError(FEATURE_OFF_MESSAGE, 404);
}
/** Recruiting mode: with `managed` on and `managed_handoff` off, coordinators can apply but nobody can hand a file off yet. */
export function assertHandOffOn() {
  if (!isFeatureOn('managed_handoff')) throw new AuthError('Hand-offs to coordinators are not open yet.', 403);
}
/** Handing off needs a workspace of your own: the file is created there with Relay's normal forms first. */
export function requireWorkspaceOwner(user: Parameters<typeof getEntitlements>[0]) {
  const kind = getEntitlements(user).kind;
  if (kind !== 'agent_workspace' && kind !== 'coordinator' && kind !== 'admin') throw new AuthError('Ask your broker or Relay to turn on your agent workspace first, then hand the file off from there.', 403);
}
export function fail(error: unknown, label: string) {
  if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error(`Managed ${label} failed:`, error);
  return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
}
