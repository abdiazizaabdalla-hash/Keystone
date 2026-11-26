import { describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/supabase', () => {
  const err = { data: null, error: { message: 'relation does not exist' }, count: null };
  const chain: any = new Proxy(function () {}, { get: (_t, p) => (p === 'then' ? (res: any) => res(err) : chain), apply: () => chain });
  return { supabaseServer: { from: () => chain, rpc: () => chain, auth: { admin: {} } } };
});
describe('safety: missing tables / push not configured never throw', () => {
  it('pushPending with no VAPID keys is a no-op', async () => {
    delete process.env.VAPID_PRIVATE_KEY; delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const { pushPending } = await import('@/lib/push/store');
    expect(await pushPending(['u1'])).toBe(0);
  });
  it('pushPending with keys but missing tables does not throw', async () => {
    process.env.VAPID_PRIVATE_KEY = 'x'; process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = 'y';
    vi.resetModules();
    const { pushPending } = await import('@/lib/push/store');
    await expect(pushPending(['u1'])).resolves.toBeTypeOf('number');
  });
  it('AI cache with a missing table returns nothing and does not throw', async () => {
    const { getCachedRead, putCachedRead } = await import('@/lib/aiReadCache');
    expect(await getCachedRead('u1', 'abc', 'v')).toBeNull();
    await expect(putCachedRead('u1', 'abc', 'v', { a: 1 })).resolves.toBeUndefined();
  });
  it('webhook hand-off with missing tables does not throw', async () => {
    const { supabaseEventStore } = await import('@/lib/automation/events');
    expect(supabaseEventStore).toBeDefined();
    const { queueWebhookDeliveries } = await import('@/lib/webhooks/store');
    await expect(queueWebhookDeliveries('u1', { id: 'e', type: 'contract_uploaded', occurredAt: new Date().toISOString(), transactionId: null, listingId: null, data: {} } as any)).resolves.toBeDefined();
  });
  it('recording an agent visit with a missing table does not throw', async () => {
    const { recordAgentVisit } = await import('@/lib/agentVisits');
    await expect(recordAgentVisit('agent1', 'tx1')).resolves.toBeUndefined();
    await expect(recordAgentVisit('agent1', null)).resolves.toBeUndefined();
  });
});
