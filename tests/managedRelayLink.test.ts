import { describe, expect, it } from 'vitest';
import { requestSignature, signStartToken, verifyRequest, verifyStartToken } from '@/lib/managed/relayLink';

const secret = 'test-secret-0123456789abcdef';

describe('relay account link', () => {
  it('round-trips a start token', () => {
    const t = verifyStartToken(signStartToken({ managedUserId: 'u1', email: 'TC@Example.com', name: 'T C' }, secret), secret);
    expect(t?.managedUserId).toBe('u1');
    expect(t?.email).toBe('tc@example.com');
  });
  it('rejects a wrong secret, tampering and expiry', () => {
    const tok = signStartToken({ managedUserId: 'u1', email: 'a@b.com', name: '' }, secret, 1_000_000);
    expect(verifyStartToken(tok, 'another-secret-0123456789ab', 1_000_000)).toBeNull();
    const [b, s] = tok.split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(b, 'base64url').toString()), managedUserId: 'u2' })).toString('base64url');
    expect(verifyStartToken(`${forged}.${s}`, secret, 1_000_000)).toBeNull();
    expect(verifyStartToken(tok, secret, 1_000_000 + 2 * 3600 * 1000)).toBeNull();
    expect(() => signStartToken({ managedUserId: 'u1', email: 'a@b.com', name: '' }, '')).toThrow();
  });
  it('accepts a fresh signed request and rejects stale, altered or unsigned ones', () => {
    const now = 1_700_000_000_000;
    const body = JSON.stringify({ managedUserId: 'u1' });
    const sig = requestSignature(now, body, secret);
    expect(verifyRequest(String(now), sig, body, secret, now + 1000)).toBe(true);
    expect(verifyRequest(String(now), sig, body + ' ', secret, now + 1000)).toBe(false);
    expect(verifyRequest(String(now), sig, body, secret, now + 6 * 60 * 1000)).toBe(false);
    expect(verifyRequest(null, sig, body, secret, now)).toBe(false);
    expect(verifyRequest(String(now), sig, body, '', now)).toBe(false);
  });
});
