import { describe, it, expect } from 'vitest';
import { closeLockState, CLOSE_GRACE_HOURS } from '@/lib/closedLockCore';

const H = 3600 * 1000;
const closedAt = '2026-12-01T12:00:00.000Z';
const at = (hours: number) => new Date(new Date(closedAt).getTime() + hours * H);

describe('closed-deal lock', () => {
  it('is open for any stage other than Closed', () => {
    expect(closeLockState('Under Contract', closedAt, at(500)).state).toBe('open');
    expect(closeLockState('Under Contract', null).state).toBe('open');
  });
  it('never locks a deal closed before the lock existed (no closed_at)', () => {
    expect(closeLockState('Closed', null, at(5000)).state).toBe('open');
    expect(closeLockState('Closed', undefined, at(5000)).state).toBe('open');
  });
  it('gives a 72-hour undo window, then locks', () => {
    expect(CLOSE_GRACE_HOURS).toBe(72);
    expect(closeLockState('Closed', closedAt, at(0)).state).toBe('grace');
    expect(closeLockState('Closed', closedAt, at(71.9)).state).toBe('grace');
    expect(closeLockState('Closed', closedAt, at(72)).state).toBe('locked');
    expect(closeLockState('Closed', closedAt, at(1000)).state).toBe('locked');
  });
  it('reports when the lock starts', () => {
    expect(closeLockState('Closed', closedAt, at(1)).locksAt).toBe(at(72).toISOString());
  });
  it('treats a bad timestamp as open rather than locking someone out', () => {
    expect(closeLockState('Closed', 'not a date').state).toBe('open');
  });
});
