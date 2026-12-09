import { createHmac, timingSafeEqual } from 'crypto';

// Links a coordinator's RelayManaged login to their relaytc.com login. The two sites have separate databases and separate sign-ins, so
// the link is made by proving ownership of BOTH accounts: a signed token leaves RelayManaged, the person confirms while signed in to
// Relay, and Relay then tells RelayManaged (a signed server-to-server call) which Relay account was linked and what plan it has.
// Both directions are signed with the secret both sites hold (MANAGED_LINK_SECRET). The emails do not have to match.
export const linkSecret = () => process.env.MANAGED_LINK_SECRET || '';
export const relaySiteUrl = () => (process.env.RELAY_SITE_URL || 'https://www.relaytc.com').replace(/\/$/, '');
export const managedSiteUrl = () => (process.env.MANAGED_SITE_URL || 'https://relaymanaged.com').replace(/\/$/, '');
export const RELAY_COORDINATOR_PAGE = 'https://www.relaytc.com/for-tcs';

const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64url');
const mac = (s: string, secret: string) => createHmac('sha256', secret).update(s).digest('base64url');
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export interface StartToken { purpose: 'managed-to-relay'; managedUserId: string; email: string; name: string; iat: number; exp: number }

export function signStartToken(i: { managedUserId: string; email: string; name: string }, secret: string, now = Date.now(), ttlSeconds = 3600): string {
  if (secret.length < 16) throw new Error('MANAGED_LINK_SECRET is not set');
  const p: StartToken = { purpose: 'managed-to-relay', managedUserId: i.managedUserId, email: i.email.trim().toLowerCase(), name: i.name, iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + ttlSeconds };
  const body = b64(JSON.stringify(p));
  return `${body}.${mac(body, secret)}`;
}

export function verifyStartToken(token: string, secret: string, now = Date.now()): StartToken | null {
  if (secret.length < 16 || typeof token !== 'string' || token.length > 2000) return null;
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined || !same(mac(body, secret), sig)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as StartToken;
    if (p.purpose !== 'managed-to-relay' || !p.managedUserId || typeof p.exp !== 'number' || p.exp * 1000 < now) return null;
    return p;
  } catch { return null; }
}

/** Server-to-server: signature over "<timestamp>.<body>", valid for five minutes. */
export const requestSignature = (ts: number, body: string, secret: string) => mac(`${ts}.${body}`, secret);
export function verifyRequest(ts: string | null, sig: string | null, body: string, secret: string, now = Date.now()): boolean {
  if (secret.length < 16 || !ts || !sig || !/^\d{10,13}$/.test(ts)) return false;
  const t = Number(ts);
  if (Math.abs(now - t) > 5 * 60 * 1000) return false;
  return same(requestSignature(t, body, secret), sig);
}

export async function postSigned(url: string, payload: Record<string, unknown>, secret: string): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const body = JSON.stringify(payload);
  const ts = Date.now();
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-link-ts': String(ts), 'x-link-sig': requestSignature(ts, body, secret) }, body, signal: AbortSignal.timeout(10_000) });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch { return { ok: false, status: 0, data: {} }; }
}

export interface RelayLink { relayUserId: string; email: string; plan: string | null; at: string }
