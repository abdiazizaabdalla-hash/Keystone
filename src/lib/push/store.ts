import * as webpush from 'web-push';
import { supabaseServer } from '../supabase';
import { buildPayload, isGone, PUSH_MAX_AGE_MS } from './core';

// Sends notification-bell rows to people's installed apps / browsers. Every row in `notifications` is pushed at most once
// (pushed_at); failures never throw into the request that created the notification.

let configured: boolean | null = null;
export function pushConfigured(): boolean {
  if (configured !== null) return configured;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return (configured = false);
  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:support@relaytc.com', pub, priv);
  } catch (error) {
    console.error('Push keys are not valid, push is off:', error instanceof Error ? error.message : error);
    return (configured = false);
  }
  return (configured = true);
}

async function sendToUser(userId: string, payload: string): Promise<void> {
  const { data: subs } = await supabaseServer.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId);
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint as string, keys: { p256dh: s.p256dh as string, auth: s.auth as string } }, payload, { TTL: 3600 });
      await supabaseServer.from('push_subscriptions').update({ last_success_at: new Date().toISOString(), failures: 0 }).eq('id', s.id);
    } catch (error) {
      const code = (error as { statusCode?: number }).statusCode;
      if (isGone(code)) await supabaseServer.from('push_subscriptions').delete().eq('id', s.id);
      else console.error('Push send failed:', code ?? error);
    }
  }
}

/** Push every not-yet-pushed bell row (optionally for just some people). Returns how many rows were handled. */
export async function pushPending(userIds?: string[]): Promise<number> {
  try {
    if (!pushConfigured()) return 0;
    const since = new Date(Date.now() - PUSH_MAX_AGE_MS).toISOString();
    let q = supabaseServer
      .from('notifications')
      .select('id, recipient_user_id, title, body, link')
      .is('pushed_at', null)
      .is('read_at', null)
      .gte('created_at', since)
      .limit(200);
    if (userIds && userIds.length) q = q.in('recipient_user_id', userIds);
    const { data: rows } = await q;
    if (!rows || rows.length === 0) return 0;
    const { data: subbed } = await supabaseServer.from('push_subscriptions').select('user_id').in('user_id', [...new Set(rows.map((r) => r.recipient_user_id as string))]);
    const hasDevice = new Set((subbed ?? []).map((s) => s.user_id as string));
    for (const row of rows) {
      // Claim first so two overlapping runs never send the same row twice.
      const { data: claimed } = await supabaseServer.from('notifications').update({ pushed_at: new Date().toISOString() }).eq('id', row.id).is('pushed_at', null).select('id');
      if (!claimed || claimed.length === 0) continue;
      if (!hasDevice.has(row.recipient_user_id as string)) continue;
      await sendToUser(row.recipient_user_id as string, JSON.stringify(buildPayload({ id: row.id as string, title: row.title as string, body: (row.body as string | null) ?? null, link: (row.link as string | null) ?? null })));
    }
    return rows.length;
  } catch (error) {
    console.error('pushPending failed:', error);
    return 0;
  }
}
