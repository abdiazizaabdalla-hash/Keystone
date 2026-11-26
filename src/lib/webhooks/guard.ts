import { NextRequest } from 'next/server';
import { getUserFromRequest, AuthError } from '../auth';
import { userMayAutomate } from '../automation/plan';
import { isPlatformAdmin } from '../privileged';
import { integrationsAvailableFor } from '../integrationsAccess';
import { assertNotCollaborator } from '../workspaceGuard';

export const INTEGRATIONS_BETA_MESSAGE = 'Integrations are in a closed beta and are not open to your account yet.';
export const INTEGRATIONS_PLAN_MESSAGE = 'API keys and webhooks are included in Relay Pro and Team.';

/** Session caller who may manage integrations: a workspace owner on a plan that includes automation. */
export async function requireIntegrationsOwner(request: NextRequest) {
  const { user } = await getUserFromRequest(request);
  if (!userMayAutomate(user)) throw new AuthError(INTEGRATIONS_PLAN_MESSAGE, 403);
  if (!integrationsAvailableFor(user.email, isPlatformAdmin(user))) throw new AuthError(INTEGRATIONS_BETA_MESSAGE, 403);
  return user;
}

/** Slack is open to every workspace owner on any plan. Free agent portal logins are still refused. */
export async function requireSlackOwner(request: NextRequest) {
  const { user } = await getUserFromRequest(request);
  assertNotCollaborator(user);
  return user;
}

export { cleanEvents } from './core';
