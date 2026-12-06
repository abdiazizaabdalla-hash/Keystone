import { describe, expect, it } from 'vitest';
import { cleanProfile } from '@/lib/managed/profileRules';

describe('cleanProfile', () => {
  it('needs a name', () => expect(cleanProfile({ fullName: '  ' })).toMatchObject({ ok: false }));
  it('trims and limits', () => {
    const r = cleanProfile({ fullName: ' Dana Okafor ', businessName: 'Okafor Closings LLC', phone: '512-555-0100', years: '7.4', bio: 'x'.repeat(5000) });
    expect(r.ok && r.value).toMatchObject({ fullName: 'Dana Okafor', businessName: 'Okafor Closings LLC', years: 7 });
    expect(r.ok && r.value.bio.length).toBe(2000);
  });
  it('allows only https links', () => {
    expect(cleanProfile({ fullName: 'A', website: 'http://a.com' })).toMatchObject({ ok: false });
    expect(cleanProfile({ fullName: 'A', website: 'javascript:alert(1)' })).toMatchObject({ ok: false });
    expect(cleanProfile({ fullName: 'A', photoUrl: 'ftp://x' })).toMatchObject({ ok: false });
    expect(cleanProfile({ fullName: 'A', website: 'https://a.com', photoUrl: 'https://a.com/p.jpg' })).toMatchObject({ ok: true });
  });
});
