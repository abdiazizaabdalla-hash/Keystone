import { describe, expect, it } from 'vitest';
import { cleanSnapshot, relayPlanIsPaid } from '@/lib/managed/relayLink';

describe('managed to Relay file copy', () => {
  it('only a paid plan counts', () => {
    for (const p of ['pro', 'team', 'solo']) expect(relayPlanIsPaid(p)).toBe(true);
    for (const p of ['free', '', null, undefined, 'canceled']) expect(relayPlanIsPaid(p as string | null | undefined)).toBe(false);
  });
  it('drops control characters, limits tasks and keeps listings flagged', () => {
    const tasks = Array.from({ length: 80 }, (_, i) => ({ name: `T${i}`, completed: i % 2 === 0, sortOrder: i }));
    const s = cleanSnapshot({ managedUserId: 'm', relayUserId: 'r', number: 'RM-9', kind: 'listing', address: '1 Main\u0000 St', agent: { name: 'A' }, tasks });
    expect(s?.kind).toBe('listing');
    expect(s?.address).toBe('1 Main  St');
    expect(s?.tasks).toHaveLength(60);
  });
});

import { relayCanReceiveFiles } from '@/lib/managed/relayLink';
describe('who may receive files', () => {
  it('paid or trial yes, free no', () => {
    expect(relayCanReceiveFiles('pro')).toBe(true);
    expect(relayCanReceiveFiles('trial')).toBe(true);
    expect(relayCanReceiveFiles('free')).toBe(false);
  });
});
