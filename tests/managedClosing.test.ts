import { describe, expect, it } from 'vitest';
import { payoutPhase, payoutReleaseBy } from '@/lib/managed/closing';

describe('closing helpers', () => {
  it('releases within 24 hours of closing', () => {
    expect(payoutReleaseBy('2026-12-01T10:00:00.000Z')).toBe('2026-12-18');
    expect(payoutReleaseBy('2026-12-19T10:00:00.000Z')).toBe('2027-01-01');
    expect(payoutReleaseBy(null)).toBeNull();
    expect(payoutReleaseBy('not a date')).toBeNull();
  });
  it('says where the payout is', () => {
    expect(payoutPhase('settled', true)).toBe('sent');
    expect(payoutPhase('waiting', false)).toBe('connect');
    expect(payoutPhase('waiting', true)).toBe('queued');
    expect(payoutPhase(null, true)).toBe('queued');
  });
});
