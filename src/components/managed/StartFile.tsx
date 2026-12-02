'use client';
import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';

// Shared by Relay's own new-transaction and listings pages. With ?managed=<request id> in the address, the same creation screen is used
// (same agreement upload, same fields, same checklist), plus a banner, and a checkmark before the file is created.
export interface ManagedStart { id: string | null; number: string | null; ready: boolean | null }

export function useManagedStart(): ManagedStart {
  const [s, setS] = useState<ManagedStart>({ id: null, number: null, ready: null });
  useEffect(() => {
    const t = setTimeout(async () => {
      const id = new URLSearchParams(window.location.search).get('managed');
      if (!id) return;
      setS({ id, number: null, ready: null });
      try {
        const res = await authFetch(`/api/managed/requests/${id}`);
        if (!res.ok) { setS({ id, number: null, ready: false }); return; }
        const d = await res.json();
        setS({ id, number: d.number, ready: !d.hasFile && d.status !== 'cancelled' });
      } catch { setS({ id, number: null, ready: false }); }
    }, 0);
    return () => clearTimeout(t);
  }, []);
  return s;
}

export async function linkManagedFile(requestId: string, fileId: string, approved: boolean) {
  const res = await authFetch(`/api/managed/requests/${requestId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'attach_file', fileId, approved }) });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(`The file was created, but could not be linked to RelayManaged: ${d.error || 'try again'}. Press the button again to retry the link.`);
  }
}

export function ManagedStartBanner({ managed, kind }: { managed: ManagedStart; kind: 'transaction' | 'listing' }) {
  if (!managed.id) return null;
  const doc = kind === 'listing' ? 'listing agreement' : 'purchase agreement';
  return (
    <div className="mb-6 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200" role="status">
      <p className="font-semibold">RelayManaged file{managed.number ? ` ${managed.number}` : ''}: your coordinator has accepted.</p>
      <p className="text-xs mt-1">{managed.ready === false ? 'This request is not waiting for a file. Open RelayManaged to see its status.' : `Start by uploading the ${doc} below. We read it and fill in the details. Check them, tick the box at the bottom, and your coordinator is added to the file.`}</p>
    </div>
  );
}

export function ManagedApproveBox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="mt-6 flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-slate-100 cursor-pointer">
      <input type="checkbox" className="mt-1 h-4 w-4" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span><strong>Everything looks good.</strong> The agreement was uploaded and these details match it. Your coordinator is added to the file when you create it.</span>
    </label>
  );
}
