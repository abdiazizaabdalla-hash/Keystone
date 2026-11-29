// Pure helpers for web push (no database, no network) so they can be unit tested.

export interface PushPayload {
  title: string;
  body?: string;
  url: string;
  tag?: string;
}

export interface SubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** A browser push endpoint is always an https URL on the browser vendor's own service. */
export function cleanSubscription(raw: unknown): SubscriptionInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const endpoint = typeof r.endpoint === 'string' ? r.endpoint.trim() : '';
  const p256dh = typeof r.keys?.p256dh === 'string' ? r.keys.p256dh : '';
  const auth = typeof r.keys?.auth === 'string' ? r.keys.auth : '';
  if (!endpoint || endpoint.length > 1000 || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) return null;
  try {
    const u = new URL(endpoint);
    if (u.protocol !== 'https:') return null;
  } catch {
    return null;
  }
  return { endpoint, p256dh, auth };
}

/** Only same-site paths may be opened from a notification tap. */
export function safeLink(link: string | null | undefined): string {
  if (!link || !link.startsWith('/') || link.startsWith('//')) return '/dashboard';
  return link;
}

export function buildPayload(n: { id: string; title: string; body: string | null; link: string | null }): PushPayload {
  return {
    title: n.title.slice(0, 120),
    body: n.body ? n.body.slice(0, 160) : undefined,
    url: safeLink(n.link),
    tag: n.id,
  };
}

/** 404 / 410 from the push service mean the device unsubscribed for good. */
export function isGone(statusCode: number | undefined): boolean {
  return statusCode === 404 || statusCode === 410;
}

export const MAX_DEVICES_PER_USER = 10;
export const PUSH_MAX_AGE_MS = 60 * 60 * 1000; // never push something older than an hour
