'use client';
import { useState } from 'react';
import { btnCls, btnLine, inputCls, post } from './shared';
import { canHold } from '@/lib/managed/holdRules';

// Put a matched file on hold, or resume it. While it is on hold nothing can be confirmed or paid, and the other side is told.
export default function HoldControl({ id, status, heldAt, holdNote, onChanged }: { id: string; status: string; heldAt?: string | null; holdNote?: string | null; onChanged: () => void }) {
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const send = async (action: 'hold' | 'resume') => {
    setBusy(true); setErr('');
    const r = await post(`/api/managed/requests/${id}`, { action, note });
    setBusy(false);
    if (!r.ok) { setErr(String(r.data.error || 'Could not do that.')); return; }
    setAsking(false); setNote(''); onChanged();
  };
  if (heldAt) {
    return (
      <div role="status" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-amber-900"><b>On hold</b> since {new Date(heldAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}.{holdNote ? ` ${holdNote}` : ''}<span className="block text-xs text-amber-800">Nothing can be confirmed or paid until it resumes.</span></div>
        <button disabled={busy} className={btnCls} onClick={() => send('resume')}>Resume file</button>
        {err && <p role="alert" className="w-full text-xs text-red-600">{err}</p>}
      </div>
    );
  }
  if (!canHold(status)) return null;
  return (
    <div className="mt-3">
      {!asking ? <button type="button" className={btnLine} onClick={() => setAsking(true)}>Put on hold</button> : (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); send('hold'); }}>
          <label className="text-xs text-slate-400 flex-1 min-w-56">Reason (optional)<input className={inputCls} maxLength={200} placeholder="Buyer is deciding, closing pushed back…" value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <button disabled={busy} className={btnCls}>Put on hold</button>
          <button type="button" className={btnLine} onClick={() => setAsking(false)}>Cancel</button>
        </form>
      )}
      {err && <p role="alert" className="mt-1 text-xs text-red-600">{err}</p>}
    </div>
  );
}
