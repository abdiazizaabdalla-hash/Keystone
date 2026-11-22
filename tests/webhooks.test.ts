import { describe, it, expect } from 'vitest';
import {
  generateApiKey, hashApiKey, looksLikeApiKey, signPayload, verifySignature, backoffSeconds, checkWebhookUrl, isPrivateAddress,
  buildWebhookBody, endpointWants, generateWebhookSecret, API_KEY_PREFIX,
} from '@/lib/webhooks/core';

describe('API keys', () => {
  it('makes a recognisable key and stores only its hash', () => {
    const k = generateApiKey();
    expect(k.key.startsWith(API_KEY_PREFIX)).toBe(true);
    expect(looksLikeApiKey(k.key)).toBe(true);
    expect(k.hash).toBe(hashApiKey(k.key));
    expect(k.hash).not.toContain(k.key);
    expect(k.key.startsWith(k.prefix)).toBe(true);
    expect(generateApiKey().key).not.toBe(k.key);
  });
  it('rejects things that are not keys', () => {
    expect(looksLikeApiKey(null)).toBe(false);
    expect(looksLikeApiKey('eyJhbGciOi.session.token')).toBe(false);
    expect(looksLikeApiKey(API_KEY_PREFIX)).toBe(false);
  });
});

describe('signing', () => {
  const secret = generateWebhookSecret();
  const body = buildWebhookBody({ id: 'e1', type: 'deal_closed', occurredAt: '2026-11-22T10:00:00Z', transactionId: 't1', listingId: null, data: {} });
  it('verifies a good signature and refuses a changed body, wrong secret or old timestamp', () => {
    const now = 1_800_000_000_000;
    const header = signPayload(secret, body, now / 1000);
    expect(verifySignature(secret, body, header, 300, now)).toBe(true);
    expect(verifySignature(secret, body + ' ', header, 300, now)).toBe(false);
    expect(verifySignature('whsec_other', body, header, 300, now)).toBe(false);
    expect(verifySignature(secret, body, header, 300, now + 301_000)).toBe(false);
    expect(verifySignature(secret, body, 'garbage', 300, now)).toBe(false);
  });
});

describe('retry timing', () => {
  it('waits longer each time and stops growing at 12 hours', () => {
    expect([1, 2, 3, 4, 5, 9].map(backoffSeconds)).toEqual([60, 300, 1800, 7200, 43200, 43200]);
  });
});

describe('webhook URL safety', () => {
  it('accepts a normal https address', () => {
    expect(checkWebhookUrl('https://hooks.zapier.com/hooks/catch/1/abc/')).toMatchObject({ ok: true });
  });
  it.each([
    'http://example.com/hook', 'https://localhost/x', 'https://127.0.0.1/x', 'https://10.0.0.5/x', 'https://192.168.1.1/x',
    'https://169.254.169.254/latest/meta-data', 'https://[::1]/x', 'https://intranet/x', 'https://user:pw@example.com/x', 'not a url', '',
    'https://service.internal/x', 'https://172.16.0.1/x', 'https://[::ffff:10.0.0.1]/x',
  ])('refuses %s', (u) => {
    expect(checkWebhookUrl(u).ok).toBe(false);
  });
  it('knows private ranges', () => {
    expect(isPrivateAddress('8.8.8.8')).toBe(false);
    expect(isPrivateAddress('172.32.0.1')).toBe(false);
    expect(isPrivateAddress('100.64.0.1')).toBe(true);
    expect(isPrivateAddress('fd00::1')).toBe(true);
  });
});

describe('event filter', () => {
  it('empty means everything; otherwise only the listed types', () => {
    expect(endpointWants([], 'deal_closed')).toBe(true);
    expect(endpointWants(['date_changed'], 'deal_closed')).toBe(false);
    expect(endpointWants(['date_changed'], 'date_changed')).toBe(true);
  });
});
