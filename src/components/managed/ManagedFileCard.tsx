'use client';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { isFeatureOnClient } from '@/lib/features';
import { CONFIRM_COPY } from '@/lib/managed/settlement';
import { MANAGED_DEAL_TYPES } from '@/lib/managed/types';
import { STAGES, nextStep, stageIndex } from '@/lib/managed/journey';
import { cityStateFrom } from '@/lib/managed/address';
import { STATUS_LABEL, btnCls, btnLine, cardCls, inputCls, money, post } from './shared';

interface Detail { id: string; number: string; status: string; hasFile?: boolean; setupApprovedAt?: string | null; canApprove?: boolean; role: 'coordinator' | 'client'; closing: { state: string; confirmations: { party: string; at: string; auto?: boolean }[]; autoConfirmOn: string | null }; amounts: { feeCents?: number; payoutCents?: number } }

// On a transaction or listing screen: the managed-service status, closing confirmation for both sides, and (for the owner) the hand-off.
export default function ManagedFileCard({ kind, fileId, canHandOff, defaultKeyDate, address }: { kind: 'transaction' | 'listing'; fileId: string; canHandOff: boolean; defaultKeyDate?: string | null; address?: string | null }) {
  const on = isFeatureOnClient('managed');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState(() => { const cs = cityStateFrom(address); return { city: cs.city, state: cs.state || 'TX', dealType: 'Resale', side: '', keyDate: defaultKeyDate || '' }; });

  const load = useCallback(async () => {
    try {
      const mine = await authFetch('/api/managed/mine');
      if (!mine.ok) return;
      const { files } = await mine.json();
      const hit = (files as { id: string; status: string; transactionId: string | null; listingId: string | null }[]).find((x) => (kind === 'listing' ? x.listingId : x.transactionId) === fileId && !['cancelled'].includes(x.status));
      if (!hit) { setDetail(null); return; }
      const res = await authFetch(`/api/managed/requests/${hit.id}`);
      if (res.ok) setDetail(await res.json());
    } finally { setLoaded(true); }
  }, [kind, fileId]);
  useEffect(() => { if (on) load(); }, [on, load]);
  const [startNote] = useState(() => { try { const n = sessionStorage.getItem('rm-send-note') || ''; if (n) sessionStorage.removeItem('rm-send-note'); return n; } catch { return ''; } });
  if (!on || !loaded || (!detail && !canHandOff)) return null;

  const act = async (fn: () => Promise<{ ok: boolean; data: Record<string, unknown> }>, ok?: string) => {
    setBusy(true); setMsg(null);
    try { const r = await fn(); if (!r.ok) setMsg(String(r.data.error)); else { if (ok) setMsg(ok); await load(); } } finally { setBusy(false); }
  };

  if (!detail) {
    const STEPS = ['File started', 'Send to a coordinator', 'Matched'];
    return (
      <section id="send" className="rounded-2xl border-2 border-[#2563eb] bg-white p-5 shadow-sm" aria-label="Send to a coordinator">
        <ol className="grid grid-cols-3 gap-2 mb-4">{STEPS.map((t, i) => <li key={t}><div className={`h-1.5 rounded-full ${i === 0 ? 'bg-emerald-500' : i === 1 ? 'bg-blue-500' : 'bg-slate-300/60'}`} /><span className={`block text-xs mt-1 ${i === 1 ? 'text-slate-100 font-semibold' : 'text-slate-500'}`}>{i === 0 ? '✓ ' : `${i + 1}. `}{t}</span></li>)}</ol>
        <h2 className="text-lg font-bold text-slate-100">Not sent to a coordinator yet</h2>
        <p className="text-sm text-slate-300 mb-4 max-w-2xl">{startNote || `New files are sent automatically when they are created. This one was not, so fill in what is missing and send it. A vetted coordinator accepts it (usually within hours) and is added here. Billed at closing.`}</p>
        <div className="grid sm:grid-cols-5 gap-3">
          <label className="text-xs text-slate-400">City<input className={inputCls} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
          <label className="text-xs text-slate-400">State<input className={inputCls} maxLength={2} value={f.state} onChange={(e) => setF({ ...f, state: e.target.value.toUpperCase() })} /></label>
          <label className="text-xs text-slate-400">Deal type<select className={inputCls} value={f.dealType} onChange={(e) => setF({ ...f, dealType: e.target.value })}>{MANAGED_DEAL_TYPES.map((d) => <option key={d}>{d}</option>)}</select></label>
          <label className="text-xs text-slate-400">{kind === 'listing' ? 'List date' : 'Closing date'}<input type="date" className={inputCls} value={f.keyDate} onChange={(e) => setF({ ...f, keyDate: e.target.value })} /></label>
          <div className="flex items-end"><button disabled={busy} className={btnCls} onClick={() => act(() => post('/api/managed/handoff', { kind, fileId, ...f }), 'Sent. We are finding your coordinator.')}>{busy ? 'Sending…' : 'Send to a coordinator'}</button></div>
        </div>
        {msg && <p role="status" className="mt-3 text-sm text-amber-300">{msg}</p>}
      </section>
    );
  }

  const mine = detail.role;
  const done = detail.closing.confirmations.some((c) => c.party === mine);
  const state = detail.closing.state;
  const canConfirm = ['assigned', 'in_progress', 'awaiting_confirmation'].includes(detail.status) && !done && !(mine === 'client' && state === 'open');
  return (
    <section className={cardCls} aria-label="RelayManaged">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-bold text-slate-100">RelayManaged · {detail.number}</h2><p className="text-sm text-slate-300">{STATUS_LABEL[detail.status] ?? detail.status}</p></div>
        <p className="text-sm text-slate-400">{mine === 'coordinator' ? `Your payout ${money(detail.amounts.payoutCents)}` : `Fee ${money(detail.amounts.feeCents)}, billed at closing`}</p>
      </div>
      {(() => {
        const j = { status: detail.status, hasCoordinator: !['submitted', 'offered', 'unfilled'].includes(detail.status), hasFile: Boolean(detail.hasFile), setupApproved: Boolean(detail.setupApprovedAt) };
        const idx = stageIndex(j); const step = nextStep(j, mine);
        return (
          <div className="mt-4" aria-label="Where this file is">
            <ol className="grid grid-cols-6 gap-1">{STAGES.map((st, i) => <li key={st} className="min-w-0"><div className={`h-1.5 rounded-full ${i < idx ? 'bg-emerald-500' : i === idx ? 'bg-blue-500' : 'bg-slate-300/50'}`} /><span className={`block text-[11px] mt-1 truncate ${i === idx ? 'text-slate-100 font-semibold' : 'text-slate-500'}`}>{st}</span></li>)}</ol>
            <p className={`text-sm mt-2 ${step.tone === 'action' ? 'text-blue-400 font-semibold' : step.tone === 'problem' ? 'text-red-300 font-semibold' : step.tone === 'done' ? 'text-emerald-600 font-semibold' : 'text-slate-400'}`}>{step.label}</p>
          </div>
        );
      })()}
      {detail.hasFile && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-white/10 p-4">
          {detail.setupApprovedAt
            ? <p className="text-sm font-semibold text-emerald-600">✓ Everything checked and approved</p>
            : detail.canApprove
              ? <><p className="text-sm text-slate-300 flex-1 min-w-48">Check the details and documents here, then confirm everything is set up correctly.</p><button disabled={busy} className={btnCls} onClick={() => act(() => post(`/api/managed/requests/${detail.id}`, { action: 'approve_setup' }), 'Marked as checked.')}>✓ Everything looks good</button></>
              : <p className="text-sm text-slate-400">Waiting for the agent or brokerage to confirm the file is set up correctly.</p>}
        </div>
      )}
      {['assigned', 'in_progress', 'awaiting_confirmation'].includes(detail.status) && (
        <div className="mt-4 rounded-xl border border-white/10 p-4">
          <ol className="text-sm text-slate-300 space-y-1 mb-3">
            <li>{detail.closing.confirmations.some((c) => c.party === 'coordinator') ? '✓' : '○'} Coordinator confirms closed and delivered</li>
            <li>{detail.closing.confirmations.some((c) => c.party === 'client') ? '✓' : '○'} Agent or brokerage confirms closed and satisfied{detail.closing.confirmations.find((c) => c.party === 'client')?.auto ? ' (automatic)' : ''}</li>
            <li>○ Coordinator is paid and the fee is invoiced</li>
          </ol>
          {canConfirm ? (
            <><p className="text-xs text-slate-400 mb-2 max-w-xl">{CONFIRM_COPY[mine].help}</p><button disabled={busy} className={btnCls} onClick={() => { if (window.confirm(`${CONFIRM_COPY[mine].button}? This cannot be undone.`)) act(() => post(`/api/managed/requests/${detail.id}`, { action: 'confirm' })); }}>{CONFIRM_COPY[mine].button}</button></>
          ) : done ? <p className="text-xs text-slate-400">You confirmed. {mine === 'coordinator' && detail.closing.autoConfirmOn ? `If the client does not respond, closing is confirmed for them on ${detail.closing.autoConfirmOn}.` : 'Waiting on the other side.'}</p> : <p className="text-xs text-slate-400">The coordinator confirms first.</p>}
          {mine === 'client' && detail.status === 'assigned' && <button disabled={busy} className={`${btnLine} mt-3 ml-0`} onClick={() => act(() => post(`/api/managed/requests/${detail.id}`, { action: 'different' }), 'Looking for a different coordinator.')}>Request a different coordinator</button>}
        </div>
      )}
      {msg && <p role="status" className="mt-3 text-sm text-amber-300">{msg}</p>}
    </section>
  );
}
