import { describe, expect, it } from 'vitest';
import { changesSince, snapshot, toCelebrate, type ProgressFile } from '../src/lib/managed/progress';

const f = (id: string, over: Partial<ProgressFile['journey']> = {}, role: 'client' | 'coordinator' = 'client'): ProgressFile => ({ id, label: id, role, href: `/x/${id}`, journey: { status: 'assigned', hasCoordinator: true, hasFile: true, setupApproved: true, ...over } });

describe('what is new', () => {
  it('reports nothing on a first visit', () => { expect(changesSince([f('a')], null)).toEqual([]); });
  it('reports a file that moved forward and a file that is new', () => {
    const before = snapshot([f('a', { hasCoordinator: false, hasFile: false, setupApproved: false })]);
    const c = changesSince([f('a'), f('b')], before);
    expect(c.map((x) => x.id)).toEqual(['a', 'b']);
    expect(c[0].text).toContain('In progress');
  });
  it('reports nothing when nothing moved', () => { const s = snapshot([f('a')]); expect(changesSince([f('a')], s)).toEqual([]); });
  it('closed files are celebrated, once, and not listed as changes', () => {
    const closed = f('c', { status: 'closed' });
    expect(changesSince([closed], {})).toEqual([]);
    expect(toCelebrate([closed, f('a')], [])).toHaveLength(1);
    expect(toCelebrate([closed], ['c'])).toEqual([]);
    expect(toCelebrate([closed, f('d', { status: 'closed' }), f('e', { status: 'closed' }), f('g', { status: 'closed' })], [], 2)).toHaveLength(2);
  });
});
