'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { isFeatureOnClient } from '@/lib/features';
import { CONFIRM_COPY } from '@/lib/managed/settlement';
import { STAGES, nextStep, stageIndex } from '@/lib/managed/journey';
import { cityStateFrom } from '@/lib/managed/address';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { sendDetails } from '@/lib/managed/autoSend';
import { Avatar } from './CoordinatorProfile';
import HoldControl from './HoldControl';
import { experienceLabel } from '@/lib/managed/coordinatorProfile';
import { STATUS_LABEL, btnCls, btnLine, cardCls, inputCls, money, post } from './shared';

interface Detail { heldAt?: string | null; holdNote?: string | null; client?: { id: string; name: string; photoUrl?: string | null } | null; coordinator?: { id: string; name: string; photoUrl: string | null; years: number } | null; id: string; number: string; status: string; hasFile?: boolean; setupApprovedAt?: string | null; canApprove?: boolean; role: 'coordinator' | 'client'; closing: { state: string; confirmations: { party: string; at: string; auto?: boolean }[]; autoConfirmOn: string | null }; amounts: { feeCents?: number; payoutCents?: number } }

// On a transaction or listing screen: the managed-service status, closing confirmation for both sides, and (for the owner) the hand-off.
export default function ManagedFileCard({ kind, fileId, canHandOff, defaultKeyDate, address }: { kind: 'transaction' | 'listing'; fileId: string; canHandOff: boolean; defaultKeyDate?: string | null; address?: string | null }) {
  const router = useRouter();
  const on = isFeatureOnClient('managed');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hadAny, setHadAny] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(() => { try { return new URLSearchParams(window.location.search).get('review') === '1'; } catch { return false; } });
  const triedAuto = useRef(false);
  const [f, setF] = useState(() => { const cs = cityStateFrom(address); return { city: cs.city, state: cs.state || 'TX', dealType: 'Resale', side: '', keyDate: defaultKeyDate || '' }; });

  const load = useCallback(async () => {
    try {
      const mine = await authFetch('/api/managed/mine');
      if (!mine.ok) return;
      const { files } = await mine.json();
      const hit = (files as { id: string; status: string; transactionId: string | null; listingId: string | null }[]).find((x) => (kind === 'listing' ? x.listingId : x.transactionId) === fileId && !['cancelled'].includes(x.status));
      if (!hit) { setDetail(null); setHadAny((files as { transactionId: string | null; listingId: string | null }[]).some((x) => (kind === 'listing' ? x.listingId : x.transactionId) === fileId)); return; }
      const res = await authFetch(`/api/managed/requests/${hit.id}`);
      if (res.ok) setDetail(await res.json());
    } finally { setLoaded(true); }
  }, [kind, fileId]);
  useEffect(() => { if (on) load(); }, [on, load]);
  const [startNote] = useState(() => { try { const n = sessionStorage.getItem('rm-send-note') || ''; if (n) sessionStorage.removeItem('rm-send-note'); return n; } catch { return ''; } });


  const act = async (fn: () => Promise<{ ok: boolean; data: Record<string, unknown> }>, ok?: string) => {
    setBusy(true); setMsg(null);
    try { const r = await fn(); if (!r.ok) setMsg(String(r.data.error)); else { if (ok) setMsg(ok); await load(); return r; } } finally { setBusy(false); }
    return null;
  };
  // The moment a file settles, take the person to the screen for what happens next (the agent pays; the coordinator is paid).
  const confirmClosing = async (id: string, who: 'client' | 'coordinator') => {
    if (!window.confirm(`${CONFIRM_COPY[who].button}? This cannot be undone.`)) return;
    const r = await act(() => post(`/api/managed/requests/${id}`, { action: 'confirm' }));
    if (r && r.data.settled === true) router.push(who === 'client' ? `/dashboard/managed/invoices/${id}?closed=1` : `/dashboard/managed/closed/${id}`);
  };
  const derived = sendDetails({ kind, address, city: f.city, state: cityStateFrom(address).state ? f.state : '', dealCategory: f.dealType, side: f.side, keyDate: f.keyDate });
  const sendNow = () => act(() => post('/api/managed/handoff', { kind, fileId, ...(derived.details ?? f) }), '');
  // Details are worked out from the file itself (the AI read the contract), so a complete file is sent without asking anything.
  useEffect(() => {
    if (detail || !loaded || !canHandOff || hadAny || triedAuto.current || !derived.details) return;
    triedAuto.current = true;
    sendNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, loaded, canHandOff, hadAny, derived.details]);

  if (!on || !loaded || (!detail && !canHandOff)) return null;

  if (!detail) {
    if (derived.details && !hadAny) return (
      <section id="send" className={`${cardCls} flex items-center gap-3`} aria-label="Sending to a coordinator" role="status">
        <span aria-hidden className="text-xl">➤</span><p className="text-sm font-semibold text-slate-100">{busy ? 'Sending to a coordinator…' : 'Sent. Waiting for a coordinator.'}</p>
      </section>
    );
    return (
      <section id="send" className="rounded-2xl border-2 border-[#2563eb] bg-white p-5 shadow-sm" aria-label="Send to a coordinator">
        <h2 className="text-lg font-bold text-slate-100">Not sent to a coordinator yet</h2>
        <p className="text-sm text-slate-300 mb-4 max-w-2xl">{startNote || 'Most of what a coordinator needs comes from the contract. Add what is missing and it goes out.'}</p>
        <div className="grid sm:grid-cols-4 gap-3">
          {derived.missing.includes('city') && <label className="text-xs text-slate-400">City<input className={inputCls} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>}
          {derived.missing.includes('state') && <label className="text-xs text-slate-400">State<input className={inputCls} maxLength={2} value={f.state} onChange={(e) => setF({ ...f, state: e.target.value.toUpperCase() })} /></label>}
          {derived.missing.includes('keyDate') && <label className="text-xs text-slate-400">{kind === 'listing' ? 'List date' : 'Closing date'}<input type="date" className={inputCls} value={f.keyDate} onChange={(e) => setF({ ...f, keyDate: e.target.value })} /></label>}
          <div className="flex items-end"><button disabled={busy || !derived.details} className={btnCls} onClick={sendNow}>{busy ? 'Sending…' : 'Send'}</button></div>
        </div>
        {msg && <p role="status" className="mt-3 text-sm text-amber-300">{msg}</p>}
      </section>
    );
  }

  if (detail.role === 'client' && ['submitted', 'offered', 'unfilled'].includes(detail.status)) return (
    <section className={`${cardCls} flex items-center gap-3`} aria-label="Waiting for a coordinator" role="status">
      <span aria-hidden className="text-xl">➤</span>
      <p className="text-sm font-semibold text-slate-100">{detail.status === 'unfilled' ? 'No coordinator available yet. We are still looking.' : 'Sent. Waiting for a coordinator.'}</p>
    </section>
  );

  const mine = detail.role;
  const reviewing = mine === 'coordinator' && reviewOpen && ['assigned', 'in_progress'].includes(detail.status);
  const done = detail.closing.confirmations.some((c) => c.party === mine);
  const state = detail.closing.state;
  const canConfirm = ['assigned', 'in_progress', 'awaiting_confirmation'].includes(detail.status) && !done && !detail.heldAt && !(mine === 'client' && state === 'open');
  return (
    <section className={cardCls} aria-label="RelayManaged">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-bold text-slate-100">RelayManaged · {detail.number}</h2><p className="text-sm text-slate-300">{STATUS_LABEL[detail.status] ?? detail.status}</p></div>
        <p className="text-sm text-slate-400">{mine === 'coordinator' ? `Your payout ${money(detail.amounts.payoutCents)}` : `Fee ${money(detail.amounts.feeCents)}, billed at closing`}</p>
      </div>
      {mine === 'coordinator' && detail.client && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3">
          <div className="flex items-center gap-3 min-w-0"><Avatar name={detail.client.name} photoUrl={detail.client.photoUrl} size={36} /><p className="text-sm text-slate-300 truncate">Handed off by <span className="font-semibold text-slate-100">{detail.client.name}</span></p></div>
          <Link href={`/dashboard/managed/clients/${detail.client.id}`} className={btnLine}>View agent profile</Link>
        </div>
      )}
      {reviewing && (
        <div className="mt-4 rounded-2xl border-2 border-[#2563eb] bg-blue-50/60 p-4" role="status">
          <p className="text-sm font-bold text-slate-100">You are on this file. Start here:</p>
          <ol className="text-sm text-slate-300 mt-2 space-y-1 list-decimal list-inside"><li>Read the contract in Documents and check the details above.</li><li>Check the key dates (earnest money, inspection, closing) and fix anything that is wrong.</li><li>Add them to your calendar so nothing is missed.</li></ol>
          <div className="mt-3 flex flex-wrap gap-2"><Link href="/dashboard/calendar" className={btnCls}>Add dates to my calendar</Link><button className={btnLine} onClick={() => setReviewOpen(false)}>Got it</button></div>
        </div>
      )}
      {mine === 'client' && detail.coordinator && (
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-50/60 p-4">
          <span aria-hidden className="text-emerald-600 text-xl leading-none mt-1">✓</span>
          <Avatar name={detail.coordinator.name} photoUrl={detail.coordinator.photoUrl} size={44} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-100">{detail.coordinator.name} accepted your file</p>
            <p className="text-xs text-slate-400">{experienceLabel(detail.coordinator.years)} · Vetted by RelayManaged. They are now on this file.</p>
          </div>
          <Link href={`/dashboard/managed/coordinators/${detail.coordinator.id}`} className={btnLine}>View profile</Link>
        </div>
      )}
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
            <><p className="text-xs text-slate-400 mb-2 max-w-xl">{CONFIRM_COPY[mine].help}</p><button disabled={busy} className={btnCls} onClick={() => confirmClosing(detail.id, mine)}>{CONFIRM_COPY[mine].button}</button></>
          ) : done ? <p className="text-xs text-slate-400">You confirmed. {mine === 'coordinator' && detail.closing.autoConfirmOn ? `If the client does not respond, closing is confirmed for them on ${detail.closing.autoConfirmOn}.` : 'Waiting on the other side.'}</p> : <p className="text-xs text-slate-400">The coordinator confirms first.</p>}
          {mine === 'client' && detail.status === 'assigned' && <button disabled={busy} className={`${btnLine} mt-3 ml-0`} onClick={() => act(() => post(`/api/managed/requests/${detail.id}`, { action: 'different' }), 'Looking for a different coordinator.')}>Request a different coordinator</button>}
        </div>
      )}
      <HoldControl id={detail.id} status={detail.status} heldAt={detail.heldAt} holdNote={detail.holdNote} onChanged={load} />
      {mine === 'client' && detail.status === 'closed' && (
        <div className="mt-4 rounded-2xl border-2 border-[#2563eb] bg-blue-50/60 p-5 text-center">
          <p className="text-3xl" aria-hidden>🎉</p>
          <p className="text-xs font-bold tracking-wide uppercase text-[#2563eb] mt-1">Congratulations, this file is closed</p>
          <p className="text-sm text-slate-300">Both sides confirmed it and everything is complete.</p>
          <p className="text-lg font-bold text-slate-100 mt-1">Your invoice is ready{detail.amounts.feeCents ? `: ${money(detail.amounts.feeCents)}` : ''}</p>
          <p className="text-sm text-slate-300">Due within 14 days. Paying now takes a minute.</p>
          <Link href={`/dashboard/managed/invoices/${detail.id}?closed=1`} className={`${btnCls} mt-3 inline-block`}>Pay invoice</Link>
        </div>
      )}
      {mine === 'coordinator' && detail.status === 'closed' && (
        <div className="mt-4 rounded-2xl border-2 border-emerald-500/50 bg-emerald-50/60 p-5 text-center">
          <p className="text-3xl" aria-hidden>🎉</p>
          <p className="text-xs font-bold tracking-wide uppercase text-emerald-700 mt-1">Congratulations, this file is closed</p>
          <p className="text-sm text-slate-300">Both sides confirmed it and everything is complete.</p>
          <p className="text-lg font-bold text-slate-100 mt-1">Your {money(detail.amounts.payoutCents)} payout is released within 24 hours</p>
          <Link href={`/dashboard/managed/closed/${detail.id}`} className={`${btnLine} mt-3 inline-block`}>See payout status</Link>
        </div>
      )}
      {msg && <p role="status" className="mt-3 text-sm text-amber-300">{msg}</p>}
    </section>
  );
}
