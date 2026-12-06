import { afterEach, describe, expect, it, vi } from 'vitest';
import { isFeatureOn, isFeatureOnClient } from '@/lib/features';

afterEach(() => vi.unstubAllEnvs());

describe('RelayManaged feature limits', () => {
  it('never turns on automation or templates on the managed brand, even if listed', () => {
    vi.stubEnv('NEXT_PUBLIC_BRAND', 'managed');
    vi.stubEnv('NEXT_PUBLIC_RELAY_FEATURES', 'automation,templates,managed');
    expect(isFeatureOn('automation', 'automation,templates,managed')).toBe(false);
    expect(isFeatureOn('templates', 'automation,templates,managed')).toBe(false);
    expect(isFeatureOnClient('automation')).toBe(false);
    expect(isFeatureOnClient('templates')).toBe(false);
    expect(isFeatureOnClient('managed')).toBe(true);
  });
  it('leaves relaytc.com alone', () => {
    vi.stubEnv('NEXT_PUBLIC_BRAND', '');
    vi.stubEnv('NEXT_PUBLIC_RELAY_FEATURES', 'automation,templates');
    expect(isFeatureOn('automation', 'automation,templates')).toBe(true);
    expect(isFeatureOnClient('templates')).toBe(true);
  });
});
