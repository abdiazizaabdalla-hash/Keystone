import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(p, 'utf8');

describe('RelayManaged stays separate from Relay', () => {
  it('redirects every Relay-only marketing page on the managed brand', () => {
    const cfg = read('next.config.ts');
    const managed = cfg.slice(cfg.indexOf("=== 'managed'"), cfg.indexOf('return [', cfg.indexOf("=== 'managed'") + 10) > 0 ? cfg.indexOf('async rewrites') : undefined);
    for (const src of ['/for-tcs', '/for-teams', '/get-started', '/pricing', '/faq', '/agent/login', '/for-agents', '/for-brokerages']) expect(managed).toContain(`source: '${src}'`);
  });
  it('shows no link to relaytc.com on the managed public site', () => {
    for (const f of ['src/components/managed-site/Footer.tsx', 'src/components/managed-site/Header.tsx', 'src/app/m/page.tsx', 'src/app/m/how-it-works/page.tsx', 'src/app/m/for-coordinators/page.tsx', 'src/app/m/careers/page.tsx', 'src/app/m/contact/page.tsx']) expect(read(f)).not.toMatch(/relaytc\.com/i);
  });
  it('swaps Relay header and footer for the managed ones on shared pages', () => {
    expect(read('src/components/PublicHeader.tsx')).toContain('isManagedBrand ? <ManagedHeader />');
    expect(read('src/components/PublicFooter.tsx')).toContain('isManagedBrand ? <ManagedFooter />');
  });
  it('has no self-serve sign-up on managed unless switched on', () => {
    expect(read('src/app/api/auth/signup/route.ts')).toContain('isManagedBrand && !managedSignupOpen');
    expect(read('src/app/auth/page.tsx')).toContain('!mfa && signupOpen');
  });
});
