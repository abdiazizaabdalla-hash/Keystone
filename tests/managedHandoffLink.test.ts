import { describe, expect, it } from 'vitest';
import { sameEmail, signLink, verifyLink } from '@/lib/managed/handoffLink';

const secret = 'test-secret-0123456789abcdef';
const base = { email: 'Agent@Example.com', name: 'A B', kind: 'transaction' as const, fileId: 'f1', address: '1 Main St, Albany, NY 12207', keyDate: '2027-01-15' };

describe('hand-off link', () => {
  it('round-trips and lowercases the email', () => {
    const p = verifyLink(signLink(base, secret), secret);
    expect(p?.email).toBe('agent@example.com');
    expect(p?.fileId).toBe('f1');
  });
  it('rejects a wrong secret, a tampered body and an expired link', () => {
    const t = signLink(base, secret, 1_000_000);
    expect(verifyLink(t, 'another-secret-0123456789ab', 1_000_000)).toBeNull();
    const [b, s] = t.split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(b, 'base64url').toString()), email: 'x@y.com' })).toString('base64url');
    expect(verifyLink(`${forged}.${s}`, secret, 1_000_000)).toBeNull();
    expect(verifyLink(t, secret, 1_000_000 + 25 * 3600 * 1000)).toBeNull();
  });
  it('refuses an unset or short secret, and junk', () => {
    expect(() => signLink(base, '')).toThrow();
    expect(verifyLink('abc', secret)).toBeNull();
    expect(verifyLink(signLink(base, secret), '')).toBeNull();
  });
  it('matches emails case-insensitively', () => {
    expect(sameEmail('A@b.com', ' a@B.com ')).toBe(true);
    expect(sameEmail('a@b.com', 'c@b.com')).toBe(false);
    expect(sameEmail('', '')).toBe(false);
  });
});
