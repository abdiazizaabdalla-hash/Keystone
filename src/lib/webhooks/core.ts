import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { EVENT_TYPES } from '../automation/types';

// Pure part of API keys and webhooks (no database, no network) so it is unit-testable. The store is in store.ts.

export const MAX_KEYS_PER_USER = 5;
export const MAX_ENDPOINTS_PER_USER = 5;
/** After this many failed attempts a delivery is given up on. */
export const MAX_ATTEMPTS = 6;
/** After this many deliveries in a row fail, the endpoint is switched off (and the owner can switch it back on). */
export const DISABLE_AFTER_FAILURES = 15;
export const API_KEY_PREFIX = 'rly_live_';

export function generateApiKey(): { key: string; prefix: string; hash: string } {
  const key = API_KEY_PREFIX + randomBytes(32).toString('base64url');
  return { key, prefix: key.slice(0, API_KEY_PREFIX.length + 4), hash: hashApiKey(key) };
}

export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export function looksLikeApiKey(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.startsWith(API_KEY_PREFIX) && value.length > API_KEY_PREFIX.length + 20 && value.length < 200;
}

export function generateWebhookSecret(): string {
  return 'whsec_' + randomBytes(24).toString('hex');
}

/** Signature header value: `t=<unix seconds>,v1=<hex hmac of "<t>.<body>">`. */
export function signPayload(secret: string, body: string, timestamp: number): string {
  const mac = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
  return `t=${timestamp},v1=${mac}`;
}

/** For people checking signatures on their side, and for the tests. */
export function verifySignature(secret: string, body: string, header: string, toleranceSeconds = 300, now = Date.now()): boolean {
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header);
  if (!m) return false;
  const t = Number(m[1]);
  if (Math.abs(now / 1000 - t) > toleranceSeconds) return false;
  const expected = Buffer.from(signPayload(secret, body, t).split('v1=')[1], 'hex');
  return timingSafeEqual(expected, Buffer.from(m[2], 'hex'));
}

/** Seconds to wait before attempt number `attempts + 1`: 1 min, 5 min, 30 min, 2 h, 12 h. */
export function backoffSeconds(attempts: number): number {
  return [60, 300, 1800, 7200, 43200][Math.min(Math.max(attempts - 1, 0), 4)];
}

function ipv4IsPrivate(ip: string): boolean {
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

/** True for an address a webhook must never call (loopback, private, link-local, metadata, multicast). */
export function isPrivateAddress(address: string): boolean {
  const v = isIP(address);
  if (v === 4) return ipv4IsPrivate(address);
  if (v === 6) {
    const a = address.toLowerCase();
    if (a === '::1' || a === '::') return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a);
    if (mapped) return ipv4IsPrivate(mapped[1]);
    // URL parsing rewrites ::ffff:10.0.0.1 as ::ffff:a00:1, so read that form too.
    const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(a);
    if (hex) {
      const hi = parseInt(hex[1], 16), lo = parseInt(hex[2], 16);
      return ipv4IsPrivate(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    return a.startsWith('fc') || a.startsWith('fd') || a.startsWith('fe8') || a.startsWith('fe9') || a.startsWith('fea') || a.startsWith('feb') || a.startsWith('ff');
  }
  return false;
}

/** Validates a webhook URL when it is saved. Returns the cleaned URL or a plain reason it was refused. */
export function checkWebhookUrl(raw: unknown): { ok: true; url: string } | { ok: false; error: string } {
  if (typeof raw !== 'string' || !raw.trim()) return { ok: false, error: 'Enter the URL that should receive events.' };
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return { ok: false, error: 'That is not a valid URL.' };
  }
  if (u.protocol !== 'https:') return { ok: false, error: 'The URL must start with https://.' };
  if (u.username || u.password) return { ok: false, error: 'Leave the username and password out of the URL.' };
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local') || (!host.includes('.') && !isIP(host))) {
    return { ok: false, error: 'That address is not reachable from the internet.' };
  }
  if (isPrivateAddress(host)) return { ok: false, error: 'That address is not reachable from the internet.' };
  if (u.toString().length > 500) return { ok: false, error: 'That URL is too long.' };
  return { ok: true, url: u.toString() };
}

export interface WebhookEvent {
  id: string;
  type: string;
  occurredAt: string;
  transactionId: string | null;
  listingId: string | null;
  data: Record<string, unknown>;
}

/** The JSON body sent to an endpoint. */
export function buildWebhookBody(e: WebhookEvent): string {
  return JSON.stringify({
    id: e.id,
    type: e.type,
    created_at: e.occurredAt,
    transaction_id: e.transactionId,
    listing_id: e.listingId,
    data: e.data,
  });
}

/** Does this endpoint want this event type? An empty list means all. */
export function endpointWants(events: string[] | null | undefined, type: string): boolean {
  return !events || events.length === 0 || events.includes(type);
}

/** Keeps only event types Relay actually sends. An empty list means "all". */
export function cleanEvents(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((e): e is string => typeof e === 'string' && ((EVENT_TYPES as readonly string[]).includes(e) || e === 'automation_step')) : [];
}
