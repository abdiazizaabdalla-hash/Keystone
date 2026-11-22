import { describe, it, expect, afterAll } from 'vitest';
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

import { validateDefinition } from '@/lib/automation/library';
import { stepToRequest } from '@/lib/automation/stepRequest';
import { ACTION_KINDS, RESTRICTED_ACTIONS, EXTERNAL_ACTIONS } from '@/lib/automation/types';
import { cleanEvents } from '@/lib/webhooks/core';

describe('the webhook automation step', () => {
  const def = (message: unknown) => ({ name: 'x', description: '', category: 'transaction', triggerType: 'contract_uploaded', steps: [{ id: 's1', type: 'send_webhook', when: { days: 0, direction: 'after' }, message }] });
  it('needs a message, and keeps it short', () => {
    expect(validateDefinition(def('')).ok).toBe(false);
    const ok = validateDefinition(def('x'.repeat(400)));
    expect(ok.ok && ok.value.steps[0].message?.length).toBe(300);
  });
  it('becomes a send_webhook action with the message and address filled in', () => {
    const r = stepToRequest({ id: 's1', type: 'send_webhook', when: { days: 0, direction: 'after' }, message: 'Inspection at {{address}}' }, { address: '12 Oak St' }, [], 'America/Los_Angeles', new Date('2026-11-22T12:00:00Z'));
    expect(r).toEqual({ kind: 'send_webhook', inputs: { message: 'Inspection at 12 Oak St', address: '12 Oak St' } });
  });
  it('is a known action, never a restricted one, and not an email-style external send', () => {
    expect(ACTION_KINDS).toContain('send_webhook');
    expect((RESTRICTED_ACTIONS as readonly string[]).includes('send_webhook')).toBe(false);
    expect(EXTERNAL_ACTIONS.includes('send_webhook')).toBe(false);
  });
  it('lets an endpoint ask for these steps, and drops event names Relay does not send', () => {
    expect(cleanEvents(['automation_step', 'deal_closed', 'made_up', 5])).toEqual(['automation_step', 'deal_closed']);
  });
});

import { buildSlackAuthUrl, cleanSlackConfig, slackMessageFor, slackEscape, SLACK_SCOPES } from '@/lib/connections/slackCore';

describe('Slack connection', () => {
  it('builds the sign-in URL with the three scopes and the state', () => {
    const u = new URL(buildSlackAuthUrl('123.456', 'https://www.relaytc.com/api/integrations/slack/callback', 'abc.def'));
    expect(u.origin + u.pathname).toBe('https://slack.com/oauth/v2/authorize');
    expect(u.searchParams.get('scope')).toBe(SLACK_SCOPES.join(','));
    expect(u.searchParams.get('state')).toBe('abc.def');
    expect(u.searchParams.get('redirect_uri')).toBe('https://www.relaytc.com/api/integrations/slack/callback');
  });
  it('keeps only known events and a well-formed channel', () => {
    expect(cleanSlackConfig({ channelId: 'C0123ABCD', channelName: 'deals', events: ['deal_closed', 'deal_closed', 'bogus', 7] })).toEqual({ channelId: 'C0123ABCD', channelName: 'deals', events: ['deal_closed'] });
    expect(cleanSlackConfig({ channelId: '<script>', channelName: 'x', events: [] }).channelId).toBeNull();
    expect(cleanSlackConfig({ channelId: 'C0123ABCD' }).channelId).toBeNull(); // a channel needs a name too
    expect(cleanSlackConfig(null)).toEqual({ channelId: null, channelName: null, events: [] });
  });
  it('writes plain messages and never lets an address inject Slack markup', () => {
    expect(slackMessageFor('deal_closed', { address: '12 Oak St', payload: {} })).toContain('*12 Oak St*');
    expect(slackMessageFor('date_changed', { address: 'A', payload: { closingDate: '2026-12-04' } })).toContain('closing 2026-12-04');
    expect(slackMessageFor('task_completed', { address: 'A', payload: { name: 'Inspection <!channel>' } })).toContain('&lt;!channel&gt;');
    expect(slackEscape('a & b <c>')).toBe('a &amp; b &lt;c&gt;');
    expect(slackMessageFor('step_ticked', { address: 'A', payload: {} })).toBeNull();
    expect(slackMessageFor('task_completed', { address: 'A', payload: {} })).toBeNull();
  });
});

import { integrationsAvailableFor } from '@/lib/integrationsAccess';

describe('integrations closed beta', () => {
  const keep = { p: process.env.INTEGRATIONS_PUBLIC, b: process.env.INTEGRATIONS_BETA_EMAILS };
  afterAll(() => {
    process.env.INTEGRATIONS_PUBLIC = keep.p;
    process.env.INTEGRATIONS_BETA_EMAILS = keep.b;
    if (keep.p === undefined) delete process.env.INTEGRATIONS_PUBLIC;
    if (keep.b === undefined) delete process.env.INTEGRATIONS_BETA_EMAILS;
  });
  it('is closed by default, opens for listed emails and admins, and for everyone when public', () => {
    delete process.env.INTEGRATIONS_PUBLIC;
    delete process.env.INTEGRATIONS_BETA_EMAILS;
    expect(integrationsAvailableFor('a@x.com')).toBe(false);
    expect(integrationsAvailableFor('a@x.com', true)).toBe(true);
    process.env.INTEGRATIONS_BETA_EMAILS = 'A@x.com, b@y.com';
    expect(integrationsAvailableFor('a@x.com')).toBe(true);
    expect(integrationsAvailableFor('c@z.com')).toBe(false);
    expect(integrationsAvailableFor(null)).toBe(false);
    process.env.INTEGRATIONS_PUBLIC = 'true';
    expect(integrationsAvailableFor('c@z.com')).toBe(true);
  });
});

import { fileHashOf, cacheVersion, isFresh, CACHE_MAX_AGE_DAYS } from '@/lib/aiReadCacheCore';

describe('AI read cache keys', () => {
  it('is the same for the same file and different for any change', () => {
    expect(fileHashOf('QUJD')).toBe(fileHashOf('QUJD'));
    expect(fileHashOf('QUJD')).not.toBe(fileHashOf('QUJE'));
    expect(fileHashOf('QUJD')).toMatch(/^[0-9a-f]{64}$/);
  });
  it('starts fresh when the model or prompt version changes', () => {
    expect(cacheVersion('claude-sonnet-5-5', 'v1')).not.toBe(cacheVersion('claude-haiku-5-5', 'v1'));
    expect(cacheVersion('claude-sonnet-5-5', 'v1')).not.toBe(cacheVersion('claude-sonnet-5-5', 'v2'));
  });
  it('expires after 30 days', () => {
    const now = Date.parse('2026-11-22T00:00:00Z');
    expect(isFresh('2026-11-01T00:00:00Z', now)).toBe(true);
    expect(isFresh(new Date(now - (CACHE_MAX_AGE_DAYS + 1) * 86400000).toISOString(), now)).toBe(false);
    expect(isFresh('not a date', now)).toBe(false);
  });
});

import { signOAuthState, verifyOAuthState } from '@/lib/oauthState';

describe('OAuth state keeps Slack apart from Google and QuickBooks', () => {
  it('round-trips a Slack state as slack (not settings), and still refuses tampering', () => {
    const keep = process.env.GOOGLE_CLIENT_SECRET;
    process.env.GOOGLE_CLIENT_SECRET = 'test-secret';
    try {
      const s = signOAuthState('user-1', 'slack');
      expect(verifyOAuthState(s)).toEqual({ userId: 'user-1', from: 'slack' });
      expect(verifyOAuthState(signOAuthState('user-1', 'quickbooks'))?.from).toBe('quickbooks');
      expect(verifyOAuthState(signOAuthState('user-1', 'settings'))?.from).toBe('settings');
      expect(verifyOAuthState(s.slice(0, -2) + 'xx')).toBeNull();
    } finally {
      if (keep === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
      else process.env.GOOGLE_CLIENT_SECRET = keep;
    }
  });
});
