import { describe, expect, it } from 'vitest';
import { hasRelaySubscription } from '@/lib/managed/roleRules';

describe('hasRelaySubscription', () => {
  it('is true for a paid plan', () => { expect(hasRelaySubscription('pro')).toBe(true); expect(hasRelaySubscription('Team')).toBe(true); });
  it('is false with no plan or a free or ended one', () => { for (const p of [null, undefined, '', 'free', 'trial', 'canceled']) expect(hasRelaySubscription(p)).toBe(false); });
});
