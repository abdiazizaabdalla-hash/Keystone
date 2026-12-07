import { describe, expect, it } from 'vitest';
import { canHold, cleanHoldNote, holdParty } from '../src/lib/managed/holdRules';
import { NEEDS_ACTION, nextStep } from '../src/lib/managed/journey';
import { keyDateFact, relativeDays, daysUntil } from '../src/lib/managed/tileFacts';

const f = { status: 'in_progress', hasCoordinator: true, hasFile: true, setupApproved: true };

describe('hold', () => {
  it('only matched, unclosed files can be held', () => {
    for (const s of ['assigned', 'in_progress', 'awaiting_confirmation']) expect(canHold(s)).toBe(true);
    for (const s of ['submitted', 'offered', 'closed', 'cancelled', 'unfilled']) expect(canHold(s)).toBe(false);
  });
  it('knows which side the caller is', () => {
    const r = { tc_user_id: 'tc', requested_by: 'a', payer_user_id: 'b' };
    expect(holdParty(r, 'tc')).toBe('coordinator');
    expect(holdParty(r, 'a')).toBe('client');
    expect(holdParty(r, 'b')).toBe('client');
    expect(holdParty(r, 'z')).toBeNull();
  });
  it('cleans the note', () => { expect(cleanHoldNote('  buyer   is\ndeciding ')).toBe('buyer is deciding'); expect(cleanHoldNote(5)).toBe(''); expect(cleanHoldNote('x'.repeat(500))).toHaveLength(200); });
  it('a held file asks for nothing from anyone', () => {
    expect(NEEDS_ACTION({ ...f, held: true }, 'coordinator')).toBe(false);
    expect(nextStep({ ...f, held: true }, 'client').label).toMatch(/on hold/i);
    expect(nextStep({ ...f, held: true, status: 'closed' }, 'client').tone).toBe('done');
    expect(NEEDS_ACTION(f, 'coordinator')).toBe(true);
  });
});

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
});
