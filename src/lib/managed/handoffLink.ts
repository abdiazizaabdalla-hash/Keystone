import { createHmac, timingSafeEqual } from 'crypto';

// A hand-off link carries a file from relaytc.com to relaymanaged.com. The two sites have separate logins and databases, so the link is signed
// with a secret both sites hold (MANAGED_LINK_SECRET). It proves "relaytc.com says this signed-in agent wants to hand this file off"; it grants
// no access by itself, because the claim still needs the agent to be signed in to RelayManaged with the same email.
export interface LinkPayload {
  v: 1;
  email: string;
  name: string;
  kind: 'transaction' | 'listing';
  fileId: string;
  address: string;
  keyDate: string;
  iat: number;
  exp: number;
}

const TTL_SECONDS = 24 * 3600;
const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64url');
const sign = (body: string, secret: string) => createHmac('sha256', secret).update(body).digest('base64url');

export const linkSecret = () => process.env.MANAGED_LINK_SECRET || '';
export const managedSiteUrl = () => (process.env.MANAGED_SITE_URL || 'https://relaymanaged.com').replace(/\/$/, '');

export function signLink(input: Omit<LinkPayload, 'v' | 'iat' | 'exp'>, secret: string, now = Date.now()): string {
  if (secret.length < 16) throw new Error('MANAGED_LINK_SECRET is not set');
  const payload: LinkPayload = { v: 1, ...input, email: input.email.trim().toLowerCase(), iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + TTL_SECONDS };
  const body = b64(JSON.stringify(payload));
  return `${body}.${sign(body, secret)}`;
}

/** Returns the payload when the signature is genuine and the link has not expired; otherwise null. */
export function verifyLink(token: string, secret: string, now = Date.now()): LinkPayload | null {
  if (secret.length < 16 || typeof token !== 'string' || token.length > 4000) return null;
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) return null;
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as LinkPayload;
    if (p.v !== 1 || !p.email || !p.fileId || (p.kind !== 'transaction' && p.kind !== 'listing')) return null;
    if (typeof p.exp !== 'number' || p.exp * 1000 < now) return null;
    return p;
  } catch { return null; }
}

export const sameEmail = (a: string | null | undefined, b: string | null | undefined) => Boolean(a && b) && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
