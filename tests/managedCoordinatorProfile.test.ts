import { describe, expect, it } from 'vitest';
import { coordinatorName, experienceLabel, initials } from '@/lib/managed/coordinatorProfile';

describe('coordinator profile helpers', () => {
  it('prefers the full name, then the email', () => {
    expect(coordinatorName({ email: 'a@b.com', user_metadata: { full_name: 'Dana Okafor' } })).toBe('Dana Okafor');
    expect(coordinatorName({ email: 'dana.okafor@x.com' })).toBe('Dana Okafor');
    expect(coordinatorName(null)).toBe('Your coordinator');
  });
  it('makes initials and experience text', () => {
    expect(initials('Dana Okafor')).toBe('DO');
    expect(initials('')).toBe('TC');
    expect(experienceLabel(0)).toBe('New to coordinating');
    expect(experienceLabel(1)).toBe('1 year of experience');
    expect(experienceLabel(7)).toBe('7 years of experience');
  });
});
