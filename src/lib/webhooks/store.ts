import { lookup } from 'node:dns/promises';
import { supabaseServer } from '../supabase';
import {
  MAX_ATTEMPTS, DISABLE_AFTER_FAILURES, backoffSeconds, buildWebhookBody, endpointWants, hashApiKey, isPrivateAddress,
  looksLikeApiKey, signPayload, type WebhookEvent,
} from './core';

// Database and network side of API keys and webhooks. Rules and pure helpers are in core.ts.

const DELIVERY_TIMEOUT_MS = 8000;

/** Finds the owner of an `Authorization: Bearer rly_live_...` key (and notes it was used). Null if missing, wrong or revoked. */
export async function ownerFromApiKey(authHeader: string | null): Promise<{ ownerUserId: string; keyId: string } | null> {
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!looksLikeApiKey(token)) return null;
  const { data } = await supabaseServer.from('api_keys').select('id, owner_user_id').eq('key_hash', hashApiKey(token)).is('revoked_at', null).maybeSingle();
  if (!data) return null;
  await supabaseServer.from('api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', data.id as string);
  return { ownerUserId: data.owner_user_id as string, keyId: data.id as string };
}

interface EndpointRow { id: string; url: string; secret: string; events: string[]; enabled: boolean; failure_count: number }

/** Queues one delivery per matching endpoint of the event's owner. Never throws. Returns the delivery ids queued. */
export async function queueWebhookDeliveries(ownerUserId: string, event: WebhookEvent): Promise<string[]> {
  try {
    const { data, error } = await supabaseServer.from('webhook_endpoints').select('id, events').eq('owner_user_id', ownerUserId).eq('enabled', true);
    if (error || !data?.length) return [];
    const rows = (data as { id: string; events: string[] }[])
      .filter((e) => endpointWants(e.events, event.type))
      .map((e) => ({ endpoint_id: e.id, event_id: event.id, event_type: event.type, payload: JSON.parse(buildWebhookBody(event)) }));
    if (!rows.length) return [];
    const { data: ins } = await supabaseServer.from('webhook_deliveries').insert(rows).select('id');
    return (ins ?? []).map((r) => r.id as string);
  } catch (err) {
    console.error('Webhook queue failed:', err);
    return [];
  }
}

async function resolvesPublic(hostname: string): Promise<boolean> {
  try {
    const addrs = await lookup(hostname, { all: true });
    return addrs.length > 0 && addrs.every((a) => !isPrivateAddress(a.address));
  } catch {
    return false;
  }
}

/** One attempt for one delivery. Records the outcome; never throws. */
export async function attemptDelivery(deliveryId: string): Promise<'delivered' | 'retry' | 'failed' | 'skipped'> {
  try {
    // Claim it first (push the next attempt out a couple of minutes) so the live send and the cron job can never both send it.
    const { data: claimed } = await supabaseServer.from('webhook_deliveries').update({ next_attempt_at: new Date(Date.now() + 120_000).toISOString() }).eq('id', deliveryId).eq('status', 'pending').lte('next_attempt_at', new Date().toISOString()).select('id, endpoint_id, event_type, payload, attempts, status');
    const d = claimed?.[0];
    if (!d) return 'skipped';
    const { data: ep } = await supabaseServer.from('webhook_endpoints').select('id, url, secret, events, enabled, failure_count').eq('id', d.endpoint_id as string).maybeSingle();
    if (!ep || !(ep as EndpointRow).enabled) {
      await supabaseServer.from('webhook_deliveries').update({ status: 'failed', last_error: 'Endpoint is off or deleted' }).eq('id', deliveryId);
      return 'failed';
    }
    const endpoint = ep as EndpointRow;
    const attempts = (d.attempts as number) + 1;
    let statusCode: number | null = null;
    let error: string | null = null;
    // Re-check where the name points right now, so a saved URL can't be turned toward an internal address later.
    if (!(await resolvesPublic(new URL(endpoint.url).hostname))) {
      error = 'Address is not reachable from the internet';
    } else {
      const body = JSON.stringify(d.payload);
      const ts = Math.floor(Date.now() / 1000);
      try {
        const res = await fetch(endpoint.url, {
          method: 'POST',
          redirect: 'manual',
          signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
          headers: { 'Content-Type': 'application/json', 'User-Agent': 'RelayTC-Webhooks/1', 'Relay-Event': d.event_type as string, 'Relay-Signature': signPayload(endpoint.secret, body, ts) },
          body,
        });
        statusCode = res.status;
        if (res.status < 200 || res.status >= 300) error = `Responded ${res.status}`;
      } catch (err) {
        error = err instanceof Error ? err.message.slice(0, 160) : 'Request failed';
      }
    }
    if (!error) {
      await supabaseServer.from('webhook_deliveries').update({ status: 'delivered', attempts, last_status_code: statusCode, last_error: null, delivered_at: new Date().toISOString() }).eq('id', deliveryId);
      if (endpoint.failure_count) await supabaseServer.from('webhook_endpoints').update({ failure_count: 0 }).eq('id', endpoint.id);
      return 'delivered';
    }
    const giveUp = attempts >= MAX_ATTEMPTS;
    await supabaseServer.from('webhook_deliveries').update({
      status: giveUp ? 'failed' : 'pending', attempts, last_status_code: statusCode, last_error: error,
      next_attempt_at: new Date(Date.now() + backoffSeconds(attempts) * 1000).toISOString(),
    }).eq('id', deliveryId);
    if (giveUp) {
      const failures = endpoint.failure_count + 1;
      await supabaseServer.from('webhook_endpoints').update(failures >= DISABLE_AFTER_FAILURES ? { failure_count: failures, enabled: false, disabled_reason: 'Switched off after repeated failures' } : { failure_count: failures }).eq('id', endpoint.id);
      return 'failed';
    }
    return 'retry';
  } catch (err) {
    console.error('Webhook delivery failed:', err);
    return 'retry';
  }
}

/** Sends every delivery that is due (the cron job calls this). */
export async function deliverDue(limit = 50): Promise<number> {
  const { data } = await supabaseServer.from('webhook_deliveries').select('id').eq('status', 'pending').lte('next_attempt_at', new Date().toISOString()).order('next_attempt_at').limit(limit);
  let n = 0;
  for (const r of data ?? []) {
    await attemptDelivery(r.id as string);
    n++;
  }
  return n;
}
