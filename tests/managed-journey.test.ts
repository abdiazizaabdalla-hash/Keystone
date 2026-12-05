import { describe, expect, it } from 'vitest';
import { nextStep, stageIndex, STAGES } from '@/lib/managed/journey';

const base = { status: 'submitted', hasCoordinator: false, hasFile: false, setupApproved: false };
describe('managed journey', () => {
  it('walks the six stages in order', () => {
    expect(STAGES).toHaveLength(6);
    expect(stageIndex(base)).toBe(0);
    expect(stageIndex({ ...base, status: 'assigned', hasCoordinator: true })).toBe(1);
    expect(stageIndex({ ...base, status: 'assigned', hasCoordinator: true, hasFile: true })).toBe(2);
    expect(stageIndex({ ...base, status: 'in_progress', hasCoordinator: true, hasFile: true, setupApproved: true })).toBe(3);
    expect(stageIndex({ ...base, status: 'awaiting_confirmation', hasCoordinator: true, hasFile: true, setupApproved: true })).toBe(4);
    expect(stageIndex({ ...base, status: 'closed', hasCoordinator: true, hasFile: true, setupApproved: true })).toBe(5);
  });
  it('tells the client what to do and the coordinator what is being waited on', () => {
    const matched = { ...base, status: 'assigned', hasCoordinator: true };
    expect(nextStep(matched, 'client').cta).toBe('upload');
    expect(nextStep(matched, 'coordinator').tone).toBe('waiting');
    const unapproved = { ...matched, hasFile: true };
    expect(nextStep(unapproved, 'client').cta).toBe('approve');
    const closing = { ...unapproved, setupApproved: true, status: 'awaiting_confirmation' };
    expect(nextStep(closing, 'client').cta).toBe('confirm');
    expect(nextStep(closing, 'coordinator').tone).toBe('waiting');
  });
  it('flags a file nobody could take', () => {
    expect(nextStep({ ...base, status: 'unfilled' }, 'client').tone).toBe('problem');
  });
});
