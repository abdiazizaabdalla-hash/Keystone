import { describe, expect, it } from 'vitest';
import { US_STATES, parseStates } from '@/lib/managed/states';

describe('parseStates', () => {
  it('reads codes', () => expect(parseStates('tx, OK ok zz')).toEqual(['TX', 'OK']));
  it('means every state for all or nationwide', () => { expect(parseStates('all')).toHaveLength(US_STATES.length); expect(parseStates(['Nationwide'])).toEqual(US_STATES); });
});
