import { describe, expect, it } from 'vitest';
import { keyDateFact, relativeDays, daysUntil } from '../src/lib/managed/tileFacts';
import { NEEDS_ACTION } from '../src/lib/managed/journey';

describe('tile facts', () => {
  it('words the distance to the key date', () => {
    expect(daysUntil('2027-03-05', '2027-03-01')).toBe(4);
    expect(relativeDays(0)).toBe('today'); expect(relativeDays(1)).toBe('tomorrow'); expect(relativeDays(18)).toBe('in 18 days'); expect(relativeDays(-3)).toBe('3 days ago');
  });
  it('labels a closing and a list date, and flags the next week', () => {
    const c = keyDateFact('transaction', '2027-03-05', '2027-03-01');
    expect(c.label).toBe('Closing'); expect(c.when).toBe('in 4 days'); expect(c.urgent).toBe(true); expect(c.date).toContain('Mar');
    expect(keyDateFact('listing', '2027-04-01', '2027-03-01')).toMatchObject({ label: 'List date', urgent: false });
  });
  it('a file in progress still asks the coordinator to act', () => {
    expect(NEEDS_ACTION({ status: 'in_progress', hasCoordinator: true, hasFile: true, setupApproved: true }, 'coordinator')).toBe(true);
  });
});
