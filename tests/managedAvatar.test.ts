import { describe, expect, it } from 'vitest';
import { checkAvatar, cleanCapacity, MAX_AVATAR_BYTES } from '../src/lib/managed/avatar';
import { setupSteps } from '../src/lib/managed/setupSteps';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0, 0]);

describe('profile photo checks', () => {
  it('accepts png, jpeg and webp by their bytes', () => {
    expect(checkAvatar(png)).toMatchObject({ ok: true, ext: 'png' });
    expect(checkAvatar(jpg)).toMatchObject({ ok: true, ext: 'jpg' });
    expect(checkAvatar(webp)).toMatchObject({ ok: true, ext: 'webp' });
  });
  it('rejects scripts, svg, empty and oversized files', () => {
    expect(checkAvatar(new TextEncoder().encode('<svg onload="x()"></svg>')).ok).toBe(false);
    expect(checkAvatar(new TextEncoder().encode('<script>alert(1)</script>')).ok).toBe(false);
    expect(checkAvatar(new Uint8Array(0)).ok).toBe(false);
    const big = new Uint8Array(MAX_AVATAR_BYTES + 1); big.set(png);
    expect(checkAvatar(big).ok).toBe(false);
  });
});

describe('capacity', () => {
  it('takes whole numbers from 1 to 30 only', () => {
    expect(cleanCapacity(8)).toBe(8);
    expect(cleanCapacity('12')).toBe(12);
    for (const v of [0, 31, 2.5, 'x', null, undefined, -1]) expect(cleanCapacity(v)).toBeNull();
  });
});

describe('setup checklist differs by account type', () => {
  const blank = { fullName: '', businessName: '', phone: '', coordinator: null };
  it('agents get hand-off steps, coordinators get receiving steps', () => {
    const a = setupSteps('agent', blank, { hasFiles: false, approved: true }).map((s) => s.id);
    const c = setupSteps('coordinator', blank, { hasFiles: false, approved: false }).map((s) => s.id);
    expect(a).toContain('file'); expect(a).not.toContain('capacity');
    expect(c).toContain('agreement'); expect(c).not.toContain('ready'); expect(c).not.toContain('calendar'); expect(c).not.toContain('file');
  });
  it('marks steps done from the profile', () => {
    const steps = setupSteps('agent', { avatarUrl: 'x', fullName: 'A', businessName: 'B', phone: '1', coordinator: null }, { hasFiles: true, approved: true });
    expect(steps.every((s) => s.done)).toBe(true);
  });
  it('a coordinator is ready once they have signed, with nothing to switch on', () => {
    const prof = { avatarUrl: 'x', fullName: 'A', businessName: 'B', phone: '1', coordinator: { bio: 'b', years: 2 } };
    const off = setupSteps('coordinator', prof, { hasFiles: false, approved: true, signed: false, capacity: 8 });
    expect(off.find((s) => s.id === 'agreement')).toMatchObject({ done: false, action: 'sign' });
    expect(setupSteps('coordinator', prof, { hasFiles: false, approved: true, signed: true }).every((s) => s.done)).toBe(true);
  });
});
