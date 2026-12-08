'use client';
import { useState } from 'react';
import { btnCls, btnLine, inputCls, post } from './shared';
import AgreementModal from './AgreementModal';

// A coordinator's own monthly capacity and "taking new files" switch. Paused by RelayManaged cannot be switched on here.
export default function CapacityControl({ status, available, capacity, load, onChanged }: { status: string; available: boolean; capacity: number; load: number; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [cap, setCap] = useState(String(capacity));
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [signing, setSigning] = useState(false);
  const paused = status === 'paused';
  const save = async (body: { capacity?: number; available?: boolean }) => {
    setBusy(true); setMsg('');
    const r = await post('/api/managed/capacity', body);
    setBusy(false);
    if (!r.ok) { if (r.data.code === 'agreement') { setSigning(true); return; } setMsg(String(r.data.error || 'Could not save.')); return; }
    setEditing(false); onChanged();
  };
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 w-full justify-between">
      <p className="text-sm text-slate-300">Capacity this month <b className="text-slate-100">{load} / {capacity}</b> · {paused ? 'paused by RelayManaged' : available ? 'taking new files' : 'not taking new files'}</p>
      {editing ? (
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); save({ capacity: Number(cap) }); }}>
          <label className="text-xs text-slate-400">Files per month<input type="number" min={1} max={30} className={`${inputCls} w-24 ml-2`} value={cap} onChange={(e) => setCap(e.target.value)} /></label>
          <button disabled={busy} className={btnCls}>Save</button>
          <button type="button" className={btnLine} onClick={() => { setEditing(false); setCap(String(capacity)); setMsg(''); }}>Cancel</button>
        </form>
      ) : (
        <div className="flex items-center gap-2">
          <button type="button" className={btnLine} onClick={() => setEditing(true)}>Change capacity</button>
          {!paused && <button type="button" disabled={busy} className={btnLine} onClick={() => save({ available: !available })}>{available ? 'Pause new files' : 'Take new files'}</button>}
        </div>
      )}
      {msg && <p role="alert" className="w-full text-xs text-red-600">{msg}</p>}
      {signing && <AgreementModal onClose={() => setSigning(false)} onSigned={() => { setSigning(false); save({ available: true }); }} />}
    </div>
  );
}
