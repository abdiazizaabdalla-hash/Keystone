import { describe, expect, it } from 'vitest';
import { buildPayload, cleanSubscription, isGone, safeLink } from '@/lib/push/core';

describe('push core', () => {
  it('accepts a normal https subscription', () => {
    expect(cleanSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'k', auth: 'a' } })).toEqual({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: 'k', auth: 'a' });
  });
  it('rejects http, missing keys and junk', () => {
    expect(cleanSubscription({ endpoint: 'http://x.com/a', keys: { p256dh: 'k', auth: 'a' } })).toBeNull();
    expect(cleanSubscription({ endpoint: 'https://x.com/a', keys: { p256dh: 'k' } })).toBeNull();
    expect(cleanSubscription('nope')).toBeNull();
    expect(cleanSubscription(null)).toBeNull();
  });
  it('only opens same-site links', () => {
    expect(safeLink('/dashboard/transactions/1')).toBe('/dashboard/transactions/1');
    expect(safeLink('https://evil.com')).toBe('/dashboard');
    expect(safeLink('//evil.com')).toBe('/dashboard');
    expect(safeLink(null)).toBe('/dashboard');
  });
  it('builds a short payload', () => {
    const p = buildPayload({ id: 'n1', title: 'T'.repeat(300), body: 'b'.repeat(500), link: '/dashboard' });
    expect(p.title.length).toBe(120);
    expect(p.body!.length).toBe(160);
    expect(p.tag).toBe('n1');
  });
  it('treats 404 and 410 as a gone device', () => {
    expect(isGone(410)).toBe(true);
    expect(isGone(404)).toBe(true);
    expect(isGone(500)).toBe(false);
  });
});
