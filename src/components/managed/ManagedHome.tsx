'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { isFeatureOnClient } from '@/lib/features';
import { MANAGED_DEAL_TYPES } from '@/lib/managed/types';
import { STATUS_LABEL, btnCls, btnLine, cardCls, inputCls, money, post, timeLeft } from './shared';

interface Offer { offerId: string; expiresAt: string; payoutCents: number; kind: string; city: string; state: string; dealType: string; side: string | null; keyDate: string }
interface Coord { status: string; available: boolean; capacity: number; load: number }
interface FileRow { id: string; number: string; kind: string; transactionId: string | null; listingId: string | null; city: string; state: string; dealType: string; keyDate: string; status: string; role: string; setupApproved?: boolean; amountCents: number; hasCoordinator: boolean }

interface PickFile { kind: 'transaction' | 'listing'; id: string; label: string; date: string }
// Hand off a file you already created: pick it, confirm a few details, and a coordinator is matched and added to it.
function HandOffPicker({ onDone }: { onDone: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<PickFile[]>([]);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ city: '', state: 'TX', dealType: 'Resale', keyDate: '' });
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(async () => {
      const out: PickFile[] = [];
      try {
        const tx = await authFetch('/api/transactions'); const txs = tx.ok ? await tx.json() : [];
        for (const x of Array.isArray(txs) ? txs : []) if (x.status !== 'closed' && x.status !== 'Closed') out.push({ kind: 'transaction', id: x.id, label: `Transaction: ${x.property_address || x.file_number || x.id}`, date: x.closing_date || '' });
        const ls = await authFetch('/api/listings'); const lj = ls.ok ? await ls.json() : [];
        for (const x of Array.isArray(lj) ? lj : lj.listings ?? []) out.push({ kind: 'listing', id: x.id, label: `Listing: ${x.property_address || x.id}`, date: '' });
      } catch { /* the picker simply stays empty */ }
      setFiles(out);
    }, 0);
    return () => clearTimeout(t);
  }, [open]);
  if (!open) return <button className={btnLine} onClick={() => setOpen(true)}>Hand off a file I already have</button>;
  const chosen = files.find((x) => `${x.kind}:${x.id}` === pick);
  return (
    <form className={`${cardCls} grid sm:grid-cols-6 gap-3`} onSubmit={async (e) => {
      e.preventDefault(); if (!chosen) { setErr('Choose a file.'); return; }
      setBusy(true); setErr(null);
      const r = await post('/api/managed/handoff', { kind: chosen.kind, fileId: chosen.id, ...f });
      setBusy(false);
      if (!r.ok) { setErr(String(r.data.error)); return; }
      setOpen(false); onDone('Handed off. We are finding your coordinator and will add them to that file.');
    }}>
      <label className="text-xs text-slate-400 sm:col-span-6">File<select className={inputCls} value={pick} onChange={(e) => { setPick(e.target.value); const c = files.find((x) => `${x.kind}:${x.id}` === e.target.value); if (c?.date) setF((p) => ({ ...p, keyDate: c.date.slice(0, 10) })); }}><option value="">Choose…</option>{files.map((x) => <option key={`${x.kind}:${x.id}`} value={`${x.kind}:${x.id}`}>{x.label}</option>)}</select></label>
      <label className="text-xs text-slate-400 sm:col-span-2">City<input required className={inputCls} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
      <label className="text-xs text-slate-400">State<input required maxLength={2} className={inputCls} value={f.state} onChange={(e) => setF({ ...f, state: e.target.value.toUpperCase() })} /></label>
      <label className="text-xs text-slate-400">Deal type<select className={inputCls} value={f.dealType} onChange={(e) => setF({ ...f, dealType: e.target.value })}>{MANAGED_DEAL_TYPES.map((d) => <option key={d}>{d}</option>)}</select></label>
      <label className="text-xs text-slate-400">{chosen?.kind === 'listing' ? 'List date' : 'Closing date'}<input required type="date" className={inputCls} value={f.keyDate} onChange={(e) => setF({ ...f, keyDate: e.target.value })} /></label>
      <div className="sm:col-span-6 flex gap-2"><button disabled={busy} className={btnCls}>{busy ? 'Handing off…' : 'Hand off'}</button><button type="button" className={btnLine} onClick={() => setOpen(false)}>Cancel</button></div>
      {err && <p role="alert" className="sm:col-span-6 text-sm text-red-300">{err}</p>}
    </form>
  );
}

function NewRequest({ onDone }: { onDone: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ kind: 'transaction', city: '', state: 'TX', dealType: 'Resale', side: '', keyDate: '' });
  if (!open) return <button className={btnCls} onClick={() => setOpen(true)}>Request a coordinator</button>;
  return (
    <form className={`${cardCls} grid sm:grid-cols-6 gap-3`} onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr(null);
      const r = await post('/api/managed/handoff', f);
      setBusy(false);
      if (!r.ok) { setErr(String(r.data.error)); return; }
      setOpen(false); onDone('Requested. We are finding your coordinator; you will upload the agreement once they accept.');
    }}>
      <p className="sm:col-span-6 text-xs text-slate-400">Only a few details now. Once a coordinator accepts, you upload the agreement and the file is created for you both.</p>
      <label className="text-xs text-slate-400">Type<select className={inputCls} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="transaction">Transaction</option><option value="listing">Listing</option></select></label>
      <label className="text-xs text-slate-400">City<input required className={inputCls} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
      <label className="text-xs text-slate-400">State<input required maxLength={2} className={inputCls} value={f.state} onChange={(e) => setF({ ...f, state: e.target.value.toUpperCase() })} /></label>
      <label className="text-xs text-slate-400">Deal type<select className={inputCls} value={f.dealType} onChange={(e) => setF({ ...f, dealType: e.target.value })}>{MANAGED_DEAL_TYPES.map((d) => <option key={d}>{d}</option>)}</select></label>
      <label className="text-xs text-slate-400">{f.kind === 'listing' ? 'List date' : 'Closing date'}<input required type="date" className={inputCls} value={f.keyDate} onChange={(e) => setF({ ...f, keyDate: e.target.value })} /></label>
      <div className="flex items-end gap-2"><button disabled={busy} className={btnCls}>{busy ? 'Requesting…' : 'Request'}</button><button type="button" className={btnLine} onClick={() => setOpen(false)}>Cancel</button></div>
      {err && <p role="alert" className="sm:col-span-6 text-sm text-red-300">{err}</p>}
    </form>
  );
}

const TRACK = ['Applied', 'On the waitlist', 'Active'];
const hasFile = (f: FileRow) => Boolean(f.transactionId || f.listingId);
const startHref = (f: FileRow) => (f.kind === 'listing' ? `/dashboard/listings?managed=${f.id}` : `/dashboard/transactions/new?managed=${f.id}`);
const fileHref = (f: FileRow) => (f.kind === 'listing' ? `/dashboard/listings/${f.listingId}` : `/dashboard/transactions/${f.transactionId}`);

export default function ManagedHome() {
  const [coord, setCoord] = useState<Coord | null>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [applying, setApplying] = useState(false);
  const [a, setA] = useState({ states: '', capacity: '3', years: '', website: '', business: '', bio: '', dealTypes: ['Resale'] as string[] });

  const load = useCallback(async () => {
    const [o, m] = await Promise.all([authFetch('/api/managed/offers'), authFetch('/api/managed/mine')]);
    if (o.ok) { const d = await o.json(); setCoord(d.coordinator); setOffers(d.offers); }
    if (m.ok) setFiles((await m.json()).files);
    setReady(true);
  }, []);
  useEffect(() => { const first = setTimeout(load, 0); const t = setInterval(load, 30000); return () => { clearTimeout(first); clearInterval(t); }; }, [load]);

  const run = async (fn: () => Promise<{ ok: boolean; data: Record<string, unknown> }>, success?: string) => { setMsg(null); const r = await fn(); setMsg(r.ok ? success ?? null : String(r.data.error)); await load(); return r; };
  if (!ready) return <div className="p-8 text-slate-400 text-sm">Loading…</div>;

  const clientFiles = files.filter((f) => f.role === 'client');
  const myFiles = files.filter((f) => f.role === 'coordinator');
  const step = coord ? (coord.status === 'applied' ? 0 : coord.status === 'waitlist' ? 1 : 2) : -1;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-8 space-y-8">
      <div><h1 className="text-2xl font-bold text-slate-100">RelayManaged</h1><p className="text-sm text-slate-400">Vetted coordinators for your files, or managed files for your own coordination business. Same account, same file screens.</p></div>
      {msg && <p role="status" className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-200">{msg}</p>}

      <section>
        <h2 className="text-lg font-bold text-slate-100 mb-3">Your managed files</h2>
        {isFeatureOnClient('managed_handoff')
          ? <div className="flex flex-wrap items-start gap-3"><NewRequest onDone={(m) => { setMsg(m); load(); }} /><HandOffPicker onDone={(m) => { setMsg(m); load(); }} /></div>
          : <div className={cardCls}><p className="text-sm text-slate-300 max-w-2xl">Hand-offs to coordinators open soon. We are building the coordinator network first. Coordinators can apply below.</p></div>}
        {clientFiles.length > 0 && (
          <div className="grid md:grid-cols-2 gap-3 mt-4">{clientFiles.map((f) => {
            const body = (
              <>
                <div className="flex justify-between gap-3"><p className="font-semibold text-slate-100">{f.number} · {f.city}, {f.state}</p><span className="text-xs text-slate-300">{STATUS_LABEL[f.status]}</span></div>
                <p className="text-xs text-slate-400 mt-1">{f.kind === 'listing' ? 'Listing' : 'Transaction'} · {f.dealType} · key date {f.keyDate} · fee {money(f.amountCents)}</p>
                {!hasFile(f) && f.hasCoordinator && <p className="text-xs text-emerald-600 font-semibold mt-2">A coordinator accepted. Upload the {f.kind === 'listing' ? 'listing' : 'purchase'} agreement to start the file →</p>}
                {!hasFile(f) && !f.hasCoordinator && <p className="text-xs text-slate-400 mt-2">Finding your coordinator. The file is created once they accept.</p>}
                {hasFile(f) && f.hasCoordinator && !f.setupApproved && <p className="text-xs text-amber-300 mt-2">Waiting for your check that everything is set up right</p>}
                {hasFile(f) && f.setupApproved && <p className="text-xs text-emerald-600 mt-2">✓ Set up and approved</p>}
                {f.status === 'awaiting_confirmation' && <p className="text-xs text-amber-300 mt-2">Waiting for you to confirm closing</p>}
              </>
            );
            const href = hasFile(f) ? fileHref(f) : f.hasCoordinator ? startHref(f) : null;
            return href ? <Link key={f.id} href={href} className={`${cardCls} block hover:border-white/25 transition`}>{body}</Link> : <div key={f.id} className={cardCls}>{body}</div>;
          })}</div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-bold text-slate-100 mb-3">Coordinator work</h2>
        {!coord && !applying && (
          <div className={cardCls}><p className="text-sm text-slate-300 max-w-2xl">Independent coordinators can receive managed files from brokerages and agents. You work them in your existing Relay account, next to your own deals, and are paid per file through Stripe after closing is confirmed.</p><button className={`${btnCls} mt-3`} onClick={() => setApplying(true)}>Apply as a coordinator</button></div>
        )}
        {!coord && applying && (
          <form className={`${cardCls} grid sm:grid-cols-2 gap-3`} onSubmit={(e) => { e.preventDefault(); run(() => post('/api/managed/apply', { ...a, capacity: Number(a.capacity), years: Number(a.years) }), 'Application received. We will review it and place you on the waitlist.'); }}>
            <label className="text-xs text-slate-400">States you serve<input required className={inputCls} placeholder="TX, OK" value={a.states} onChange={(e) => setA({ ...a, states: e.target.value })} /></label>
            <label className="text-xs text-slate-400">Years of experience<input required type="number" min={0} className={inputCls} value={a.years} onChange={(e) => setA({ ...a, years: e.target.value })} /></label>
            <label className="text-xs text-slate-400">Business website<input required type="url" className={inputCls} placeholder="https://yourbusiness.com" value={a.website} onChange={(e) => setA({ ...a, website: e.target.value })} /></label>
            <label className="text-xs text-slate-400">Files per month you can take<input required type="number" min={1} max={30} className={inputCls} value={a.capacity} onChange={(e) => setA({ ...a, capacity: e.target.value })} /></label>
            <label className="text-xs text-slate-400 sm:col-span-2">Business name (optional)<input className={inputCls} value={a.business} onChange={(e) => setA({ ...a, business: e.target.value })} /></label>
            <fieldset className="sm:col-span-2 flex flex-wrap gap-4 text-sm text-slate-200">{MANAGED_DEAL_TYPES.map((d) => <label key={d} className="flex items-center gap-2"><input type="checkbox" checked={a.dealTypes.includes(d)} onChange={(e) => setA({ ...a, dealTypes: e.target.checked ? [...a.dealTypes, d] : a.dealTypes.filter((x) => x !== d) })} />{d}</label>)}</fieldset>
            <label className="text-xs text-slate-400 sm:col-span-2">About you<textarea rows={3} className={inputCls} value={a.bio} onChange={(e) => setA({ ...a, bio: e.target.value })} /></label>
            <div className="sm:col-span-2"><button className={btnCls}>Submit application</button></div>
          </form>
        )}
        {coord && coord.status !== 'active' && coord.status !== 'paused' && (
          <div className={cardCls}>
            <ol className="grid grid-cols-3 gap-2 mb-3">{TRACK.map((t, i) => <li key={t}><div className={`h-1.5 rounded-full mb-1 ${i <= step ? 'bg-blue-500' : 'bg-white/10'}`} /><span className={`text-xs ${i === step ? 'text-slate-100 font-semibold' : 'text-slate-500'}`}>{t}</span></li>)}</ol>
            <p className="text-sm text-slate-300">{coord.status === 'declined' ? 'We are not able to offer a place right now.' : coord.status === 'waitlist' ? 'You are approved and on the waitlist. Files are offered to active coordinators first. Volume varies by state and season, and nothing is guaranteed.' : 'We are reviewing your application.'}</p>
          </div>
        )}
        {coord && (coord.status === 'active' || coord.status === 'paused') && (
          <>
            <div className={`${cardCls} flex flex-wrap items-center justify-between gap-3 mb-4`}>
              <p className="text-sm text-slate-300">Capacity this month <b className="text-slate-100">{coord.load} / {coord.capacity}</b> · {coord.status === 'paused' ? 'paused by RelayManaged' : coord.available ? 'taking new files' : 'not taking new files'}</p>
            </div>
            <h3 className="text-sm font-semibold text-slate-200 mb-2">Offered to you</h3>
            {offers.length === 0 ? <p className={`${cardCls} text-sm text-slate-400`}>No open offers. New files matching your states and deal types appear here and last 24 hours.</p> : (
              <div className="grid md:grid-cols-2 gap-3 mb-4">{offers.map((o) => (
                <div key={o.offerId} className={cardCls}>
                  <div className="flex justify-between"><p className="font-semibold text-slate-100">{o.kind === 'listing' ? 'Listing' : 'Transaction'} in {o.city}, {o.state}</p><span className="text-xs text-amber-300">{timeLeft(o.expiresAt)}</span></div>
                  <p className="text-xs text-slate-400 mt-1">{o.dealType}{o.side ? ` · ${o.side}` : ''} · key date {o.keyDate}</p>
                  <p className="text-sm text-slate-200 mt-2">Your payout <b>{money(o.payoutCents)}</b></p>
                  <p className="text-xs text-slate-500 mt-1">The address and client are shown once you accept.</p>
                  <div className="flex gap-2 mt-3">
                    <button className={btnCls} disabled={coord.load >= coord.capacity || !coord.available} onClick={() => run(() => post(`/api/managed/offers/${o.offerId}`, { action: 'accept' }), 'Accepted. The file is now in your account.')}>Accept file</button>
                    <button className={btnLine} onClick={() => run(() => post(`/api/managed/offers/${o.offerId}`, { action: 'decline' }))}>Pass</button>
                  </div>
                </div>
              ))}</div>
            )}
            <h3 className="text-sm font-semibold text-slate-200 mb-2">Your managed files</h3>
            {myFiles.length === 0 ? <p className={`${cardCls} text-sm text-slate-400`}>Accepted files open in your normal Transactions and Listings, with a RelayManaged panel for closing confirmation.</p> : (
              <div className="grid md:grid-cols-2 gap-3">{myFiles.map((f) => (
                <Link key={f.id} href={fileHref(f)} className={`${cardCls} block hover:border-white/25 transition`}><div className="flex justify-between gap-3"><p className="font-semibold text-slate-100">{f.number} · {f.city}, {f.state}</p><span className="text-xs text-slate-300">{STATUS_LABEL[f.status]}</span></div><p className="text-xs text-slate-400 mt-1">{f.dealType} · key date {f.keyDate} · payout {money(f.amountCents)}</p></Link>
              ))}</div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
