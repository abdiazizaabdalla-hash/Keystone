import { describe, expect, it } from 'vitest';
import { rank, isEligible } from '@/lib/managed/matching';
import { planRound, checkAccept, canRequestDifferent, redactForOffer } from '@/lib/managed/offers';
import type { ManagedCoordinator, ManagedOffer } from '@/lib/managed/types';

const tc = (o: Partial<ManagedCoordinator> & { userId: string }): ManagedCoordinator => ({ status: 'active', available: true, states: ['TX'], dealTypes: ['Resale'], monthlyCapacity: 3, yearsExperience: 5, lastAssignedAt: null, ...o });
const now = new Date('2026-12-10T15:00:00Z');
const req = { state: 'TX', dealType: 'Resale' as const };

describe('managed pairing', () => {
  it('only offers to active, available coordinators in the state, with the deal type and room', () => {
    const list = [tc({ userId: 'ok' }), tc({ userId: 'wait', status: 'waitlist' }), tc({ userId: 'paused', status: 'paused' }), tc({ userId: 'away', available: false }), tc({ userId: 'fl', states: ['FL'] }), tc({ userId: 'land', dealTypes: ['Land'] }), tc({ userId: 'full' })];
    const out = rank(req, list, { full: 3 }, new Set()).map((c) => c.userId);
    expect(out).toEqual(['ok']);
  });
  it('treats an empty deal type list as every type and state codes as case-insensitive', () => {
    expect(isEligible(tc({ userId: 'a', dealTypes: [] }), { state: 'tx', dealType: 'Land' }, 0, new Set())).toBe(true);
  });
  it('ranks least loaded first, then longest since last file, then most experienced', () => {
    const list = [tc({ userId: 'busy' }), tc({ userId: 'recent', lastAssignedAt: '2026-12-09T00:00:00Z' }), tc({ userId: 'rested', lastAssignedAt: '2026-11-01T00:00:00Z', yearsExperience: 2 }), tc({ userId: 'senior', lastAssignedAt: '2026-11-01T00:00:00Z', yearsExperience: 9 })];
    expect(rank(req, list, { busy: 2 }, new Set()).map((c) => c.userId)).toEqual(['senior', 'rested', 'recent', 'busy']);
  });
  it('plans a round of three, never repeats a coordinator, and reports unfilled when nobody is left', () => {
    const list = ['a', 'b', 'c', 'd'].map((userId) => tc({ userId }));
    const first = planRound({ request: req, coordinators: list, loads: {}, previousOffers: [], excluded: [], now });
    expect(first.kind === 'offer' && first.tcUserIds.length).toBe(3);
    if (first.kind !== 'offer') throw new Error();
    expect(first.expiresAt).toBe('2026-12-11T15:00:00.000Z');
    const second = planRound({ request: req, coordinators: list, loads: {}, previousOffers: first.tcUserIds.map((tcUserId) => ({ tcUserId })), excluded: [], now });
    expect(second.kind === 'offer' && second.tcUserIds).toHaveLength(1);
    expect(planRound({ request: req, coordinators: list, loads: {}, previousOffers: list.map((c) => ({ tcUserId: c.userId })), excluded: [], now }).kind).toBe('unfilled');
    expect(planRound({ request: req, coordinators: list, loads: {}, previousOffers: [], excluded: ['a', 'b', 'c', 'd'], now }).kind).toBe('unfilled');
  });
  const offer = (o: Partial<ManagedOffer> = {}): ManagedOffer => ({ id: 'o1', requestId: 'r1', tcUserId: 'ok', status: 'offered', expiresAt: '2026-12-11T00:00:00Z', ...o });
  const base = { offer: offer(), requestStatus: 'offered', requestAssigned: false, tc: tc({ userId: 'ok' }), tcUserId: 'ok', monthLoad: 0, now };
  it('accepts a live offer and refuses everything else', () => {
    expect(checkAccept(base)).toEqual({ ok: true });
    expect(checkAccept({ ...base, tcUserId: 'other' })).toEqual({ ok: false, reason: 'not_yours' });
    expect(checkAccept({ ...base, offer: offer({ status: 'withdrawn' }) })).toEqual({ ok: false, reason: 'gone' });
    expect(checkAccept({ ...base, requestAssigned: true })).toEqual({ ok: false, reason: 'gone' });
    expect(checkAccept({ ...base, now: new Date('2026-12-12T00:00:00Z') })).toEqual({ ok: false, reason: 'expired' });
    expect(checkAccept({ ...base, tc: tc({ userId: 'ok', available: false }) })).toEqual({ ok: false, reason: 'unavailable' });
    expect(checkAccept({ ...base, monthLoad: 3 })).toEqual({ ok: false, reason: 'capacity' });
  });
  it('lets a client ask for a different coordinator only before work starts', () => {
    expect(canRequestDifferent('assigned', false)).toBe(true);
    expect(canRequestDifferent('assigned', true)).toBe(false);
    expect(canRequestDifferent('in_progress', false)).toBe(false);
  });
  it('hides the address, client and brokerage before accept', () => {
    const v = redactForOffer({ kind: 'transaction', city: 'Austin', state: 'TX', dealType: 'Resale', side: 'Buyer-side', keyDate: '2027-01-01', ...{ address: '1 Secret St', brokerage: 'X' } } as never, 15000);
    expect(JSON.stringify(v)).not.toMatch(/Secret|brokerage/);
    expect(v.payoutCents).toBe(15000);
  });
});
