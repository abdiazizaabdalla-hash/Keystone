import { supabaseServer } from '../supabase';
import { decryptSecret, encryptSecret } from '../encryption';
import { cleanSlackConfig, slackMessageFor, type SlackConfig } from './slackCore';

// Server side of the Slack connection: stores the (encrypted) bot token, lists channels, posts messages. Rules live in slackCore.ts.

export function slackClientId(): string {
  const id = process.env.SLACK_CLIENT_ID;
  if (!id) throw new Error('SLACK_CLIENT_ID is not set');
  return id;
}

function slackClientSecret(): string {
  const s = process.env.SLACK_CLIENT_SECRET;
  if (!s) throw new Error('SLACK_CLIENT_SECRET is not set');
  return s;
}

export function slackConfigured(): boolean {
  return Boolean(process.env.SLACK_CLIENT_ID && process.env.SLACK_CLIENT_SECRET);
}

export async function exchangeSlackCode(code: string, redirectUri: string): Promise<{ token: string; teamId: string; teamName: string; scope: string }> {
  const res = await fetch('https://slack.com/api/oauth.v2.access', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: slackClientId(), client_secret: slackClientSecret(), code, redirect_uri: redirectUri }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await res.json()) as { ok?: boolean; error?: string; access_token?: string; scope?: string; team?: { id?: string; name?: string } };
  if (!data.ok || !data.access_token || !data.team?.id) throw new Error(`Slack refused the sign-in (${data.error ?? 'no token'})`);
  return { token: data.access_token, teamId: data.team.id, teamName: data.team.name ?? 'Slack workspace', scope: data.scope ?? '' };
}

interface AccountRow { id: string; display_name: string | null; token_encrypted: string; status: string; config: Partial<SlackConfig> | null }

export async function getSlackAccount(ownerUserId: string): Promise<AccountRow | null> {
  const { data } = await supabaseServer.from('connected_accounts').select('id, display_name, token_encrypted, status, config').eq('owner_user_id', ownerUserId).eq('provider', 'slack').maybeSingle();
  return (data as AccountRow | null) ?? null;
}

export async function saveSlackAccount(ownerUserId: string, a: { teamId: string; teamName: string; token: string; scope: string }): Promise<void> {
  const existing = await getSlackAccount(ownerUserId);
  const { error } = await supabaseServer.from('connected_accounts').upsert(
    {
      owner_user_id: ownerUserId, provider: 'slack', external_id: a.teamId, display_name: a.teamName, token_encrypted: encryptSecret(a.token), scopes: a.scope,
      status: 'connected', updated_at: new Date().toISOString(),
      // Reconnecting keeps the channel and events they chose, unless it is a different workspace.
      config: existing && existing.config && existing.display_name === a.teamName ? existing.config : {},
    },
    { onConflict: 'owner_user_id,provider' }
  );
  if (error) throw error;
}

async function slackApi<T>(token: string, method: string, init: { query?: Record<string, string>; json?: Record<string, unknown> } = {}): Promise<T & { ok: boolean; error?: string }> {
  const url = new URL(`https://slack.com/api/${method}`);
  for (const [k, v] of Object.entries(init.query ?? {})) url.searchParams.set(k, v);
  const res = await fetch(url, {
    method: init.json ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(init.json ? { 'Content-Type': 'application/json; charset=utf-8' } : {}) },
    body: init.json ? JSON.stringify(init.json) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  return (await res.json()) as T & { ok: boolean; error?: string };
}

async function markNeedsReconnect(ownerUserId: string): Promise<void> {
  await supabaseServer.from('connected_accounts').update({ status: 'needs_reconnect', updated_at: new Date().toISOString() }).eq('owner_user_id', ownerUserId).eq('provider', 'slack');
}

/** Public channels the user can pick (first 200, A to Z). */
export async function listSlackChannels(ownerUserId: string): Promise<{ id: string; name: string }[]> {
  const acct = await getSlackAccount(ownerUserId);
  if (!acct) throw new Error('Slack is not connected');
  const data = await slackApi<{ channels?: { id: string; name: string }[] }>(decryptSecret(acct.token_encrypted), 'conversations.list', { query: { types: 'public_channel', exclude_archived: 'true', limit: '200' } });
  if (!data.ok) {
    if (data.error === 'invalid_auth' || data.error === 'token_revoked' || data.error === 'account_inactive') await markNeedsReconnect(ownerUserId);
    throw new Error(`Slack said: ${data.error ?? 'error'}`);
  }
  return (data.channels ?? []).map((c) => ({ id: c.id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Posts text to the chosen channel. Returns an error message, or null when it went through. Never throws. */
export async function postToSlack(ownerUserId: string, text: string): Promise<string | null> {
  try {
    const acct = await getSlackAccount(ownerUserId);
    const cfg = cleanSlackConfig(acct?.config);
    if (!acct || acct.status !== 'connected') return 'Slack is not connected';
    if (!cfg.channelId) return 'Choose a channel first';
    const data = await slackApi<Record<string, never>>(decryptSecret(acct.token_encrypted), 'chat.postMessage', { json: { channel: cfg.channelId, text, unfurl_links: false } });
    if (data.ok) return null;
    if (data.error === 'invalid_auth' || data.error === 'token_revoked' || data.error === 'account_inactive') await markNeedsReconnect(ownerUserId);
    return `Slack said: ${data.error ?? 'error'}`;
  } catch (err) {
    console.error('Slack post failed:', err);
    return 'Could not reach Slack';
  }
}

export async function disconnectSlack(ownerUserId: string): Promise<void> {
  const acct = await getSlackAccount(ownerUserId);
  if (acct) {
    try {
      await slackApi(decryptSecret(acct.token_encrypted), 'auth.revoke'); // best effort: the token stops working on Slack's side too
    } catch {
      /* the row is removed either way */
    }
  }
  await supabaseServer.from('connected_accounts').delete().eq('owner_user_id', ownerUserId).eq('provider', 'slack');
}

/** For an event Relay just recorded: post it to Slack if this owner connected Slack and switched that event on. Never throws. */
export async function notifySlackForEvent(ownerUserId: string, type: string, ref: { transactionId?: string | null; listingId?: string | null }, payload: Record<string, unknown>): Promise<void> {
  try {
    const acct = await getSlackAccount(ownerUserId);
    if (!acct || acct.status !== 'connected') return;
    const cfg = cleanSlackConfig(acct.config);
    if (!cfg.channelId || !(cfg.events as string[]).includes(type)) return;
    let address = '';
    if (ref.transactionId) {
      const { data } = await supabaseServer.from('transactions').select('property_address').eq('id', ref.transactionId).eq('tc_user_id', ownerUserId).maybeSingle();
      address = (data?.property_address as string) ?? '';
    } else if (ref.listingId) {
      const { data } = await supabaseServer.from('listings').select('property_address').eq('id', ref.listingId).maybeSingle();
      address = (data?.property_address as string) ?? '';
    }
    const text = slackMessageFor(type, { address, payload });
    if (text) await postToSlack(ownerUserId, text);
  } catch (err) {
    console.error('Slack notify failed:', err);
  }
}
