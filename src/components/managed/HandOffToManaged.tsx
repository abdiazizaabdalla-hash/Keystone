'use client';
import { useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { isManagedBrand } from '@/lib/brand';

// On relaytc.com: sends one of the agent's own files to RelayManaged, where they create (or sign in to) an account and a coordinator is found.
// Hidden until NEXT_PUBLIC_MANAGED_HANDOFF_BUTTON=1, so it can be switched on once the link secret is set on both sites.
export default function HandOffToManaged({ kind, fileId }: { kind: 'transaction' | 'listing'; fileId: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (isManagedBrand || process.env.NEXT_PUBLIC_MANAGED_HANDOFF_BUTTON !== '1') return null;
  const go = async () => {
    setBusy(true); setErr('');
    try {
      const res = await authFetch('/api/managed/link/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, fileId }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.url) { setErr(d.error || 'Could not start the hand-off. Please try again.'); return; }
      window.open(d.url, '_blank', 'noopener');
    } finally { setBusy(false); }
  };
  return (
    <div className="mb-6 rounded-xl border border-blue-400/30 bg-blue-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-sm font-semibold text-slate-100">Need a coordinator for this file?</p>
        <p className="text-xs text-slate-400 mt-0.5">Hand it off within RelayManaged. You will create or sign in to a RelayManaged account, and a coordinator is found for you.</p>
        {err && <p className="text-xs text-red-400 mt-1" role="alert">{err}</p>}
      </div>
      <button type="button" onClick={go} disabled={busy} className="px-4 py-2 bg-blue-500 hover:bg-blue-400 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition">{busy ? 'Opening…' : 'Hand off a file within RelayManaged'}</button>
    </div>
  );
}
