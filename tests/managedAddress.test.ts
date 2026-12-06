import { describe, expect, it } from 'vitest';
import { cityStateFrom } from '@/lib/managed/address';

describe('cityStateFrom', () => {
  it('reads city and state from a full address', () => {
    expect(cityStateFrom('412 Maple Ridge Dr, Austin, TX 78704')).toEqual({ city: 'Austin', state: 'TX' });
    expect(cityStateFrom('88 Willow Creek Ln, Round Rock, tx 78664-1234')).toEqual({ city: 'Round Rock', state: 'TX' });
  });
  it('returns blanks when it cannot tell', () => {
    expect(cityStateFrom('100 Test Address')).toEqual({ city: '', state: '' });
    expect(cityStateFrom(null)).toEqual({ city: '', state: '' });
  });
});
