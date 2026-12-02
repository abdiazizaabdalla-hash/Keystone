import type { ManagedCoordinator, ManagedRequestFacts } from './types';

/** A coordinator may be offered a file only when every one of these holds. */
export function isEligible(tc: ManagedCoordinator, r: ManagedRequestFacts, monthLoad: number, skip: ReadonlySet<string>): boolean {
  if (tc.status !== 'active' || !tc.available) return false;
  if (skip.has(tc.userId)) return false;
  if (!tc.states.includes(r.state.toUpperCase())) return false;
  if (tc.dealTypes.length && !tc.dealTypes.includes(r.dealType)) return false;
  return monthLoad < tc.monthlyCapacity;
}

/** Best fit first: least loaded this month, then waited longest since their last file, then most experienced. */
export function rank(r: ManagedRequestFacts, tcs: ManagedCoordinator[], loads: Record<string, number>, skip: ReadonlySet<string>): ManagedCoordinator[] {
  return tcs
    .filter((tc) => isEligible(tc, r, loads[tc.userId] ?? 0, skip))
    .sort((a, b) => {
      const fa = (loads[a.userId] ?? 0) / a.monthlyCapacity, fb = (loads[b.userId] ?? 0) / b.monthlyCapacity;
      if (fa !== fb) return fa - fb;
      const la = a.lastAssignedAt ? Date.parse(a.lastAssignedAt) : 0, lb = b.lastAssignedAt ? Date.parse(b.lastAssignedAt) : 0;
      if (la !== lb) return la - lb;
      return b.yearsExperience - a.yearsExperience;
    });
}
