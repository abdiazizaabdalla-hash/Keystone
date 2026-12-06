'use client';
import { useEffect, useMemo, useState } from 'react';
import { authFetch } from './authClient';
import { isManagedBrand } from './brand';
import { hasRelaySubscription } from './managed/roleRules';

// On RelayManaged, a coordinator's files list defaults to their MANAGED files only. Their other Relay deals live in the same account and
// stay one switch away ("All my Relay deals"). Agents and brokers always see all their own files (the managed ones are flagged inside).
const KEY = 'rm_files_scope';
export type Scope = 'managed' | 'all';

export function useManagedScope() {
  const [role, setRole] = useState<string | null>(null);
  const [plan, setPlan] = useState<string | null>(null);
  const [mode, setModeState] = useState<Scope>('managed');
  const [ids, setIds] = useState<{ tx: Set<string>; ls: Set<string> } | null>(null);

  useEffect(() => {
    if (!isManagedBrand) return;
    let alive = true;
    (async () => {
      try {
        const [me, mine] = await Promise.all([authFetch('/api/managed/me'), authFetch('/api/managed/mine')]);
        if (!alive) return;
        if (me.ok) { const m = await me.json(); setRole(m.role); setPlan(m.relayPlan ?? null); }
        if (mine.ok) {
          const files = (await mine.json()).files as { transactionId: string | null; listingId: string | null; role: string }[];
          const mineAsCoordinator = files.filter((f) => f.role === 'coordinator');
          setIds({ tx: new Set(mineAsCoordinator.map((f) => f.transactionId).filter(Boolean) as string[]), ls: new Set(mineAsCoordinator.map((f) => f.listingId).filter(Boolean) as string[]) });
        }
        const saved = localStorage.getItem(KEY);
        if (saved === 'all' || saved === 'managed') setModeState(saved);
      } catch { /* default scope */ }
    })();
    return () => { alive = false; };
  }, []);

  const applies = isManagedBrand && role === 'coordinator' && mode === 'managed' && ids !== null;
  const setMode = (m: Scope) => { setModeState(m); try { localStorage.setItem(KEY, m); } catch { /* ignore */ } };
  return useMemo(() => ({
    show: isManagedBrand && role === 'coordinator',
    // A coordinator without a Relay subscription receives files; starting or importing their own deals is a Relay feature.
    canCreate: !isManagedBrand || (role !== null && (role !== 'coordinator' || hasRelaySubscription(plan))),
    mode,
    setMode,
    onlyTx: <T extends { id: string }>(list: T[]) => (applies ? list.filter((t) => ids!.tx.has(t.id)) : list),
    onlyLs: <T extends { id: string }>(list: T[]) => (applies ? list.filter((t) => ids!.ls.has(t.id)) : list),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [role, plan, mode, ids, applies]);
}
