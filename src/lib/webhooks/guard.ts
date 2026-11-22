import { NextRequest } from 'next/server';
import { getUserFromRequest, AuthError } from '../auth';
import { userMayAutomate } from '../automation/plan';

export const INTEGRATIONS_PLAN_MESSAGE = 'API keys and webhooks are included in Relay Pro and Team.';

/** Session caller who may manage integrations: a workspace owner on a plan that includes automation. */
export async function requireIntegrationsOwner(request: NextRequest) {
  const { user } = await getUserFromRequest(request);
  if (!userMayAutomate(user)) throw new AuthError(INTEGRATIONS_PLAN_MESSAGE, 403);
  return user;
}

import { EVENT_TYPES } from '../automation/types';

/** Keeps only event types Relay actually sends. An empty list means "all". */
export function cleanEvents(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((e): e is string => typeof e === 'string' && (EVENT_TYPES as readonly string[]).includes(e)) : [];
}
