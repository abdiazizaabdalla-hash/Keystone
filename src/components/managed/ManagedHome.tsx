'use client';
import { keyDateFact } from '@/lib/managed/tileFacts';
import WhatsNew from './WhatsNew';
import SetupChecklist from './SetupChecklist';
import CoordinatorWelcome from './CoordinatorWelcome';
import GuidedTour, { type TourStep } from './GuidedTour';
import CapacityControl from './CapacityControl';
import AgreementModal from './AgreementModal';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { isFeatureOnClient } from '@/lib/features';
import { MANAGED_DEAL_TYPES } from '@/lib/managed/types';
import { STATUS_LABEL, btnCls, btnLine, cardCls, inputCls, money, post, timeLeft } from './shared';
import { NEEDS_ACTION, STAGES, nextStep, stageIndex } from '@/lib/managed/journey';

interface Offer { offerId: string; expiresAt: string; payoutCents: number; kind: string; city: string; state: string; dealType: string; side: string | null; keyDate: string }
interface Coord { status: string; available: boolean; capacity: number; load: number }
interface FileRow { id: string; address?: string | null; number: string; kind: string; transactionId: string | null; listingId: string | null; city: string; state: string; dealType: string; keyDate: string; status: string; role: string; setupApproved?: boolean; amountCents: number; hasCoordinator: boolean; createdAt?: string; tasks?: { done: number; total: number } | null; clientEmail?: string | null; side?: string | null; otherName?: string | null }

interface PickFile { kind: 'transaction' | 'listing'; id: string; label: string; date: string }
// Hand off a file you already created: pick it, confirm a few details, and a coordinator is matched and added to it.
function HandOffPicker({ onDone }: { onDone: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<PickFile[]>([]);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ city: '', state: 'NY', dealType: 'Resale', keyDate: '' });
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

const TRACK = ['Applied', 'On the waitlist', 'Active'];
const hasFile = (f: FileRow) => Boolean(f.transactionId || f.listingId);
const startHref = (f: FileRow) => (f.kind === 'listing' ? `/dashboard/listings?managed=${f.id}` : `/dashboard/transactions/new?managed=${f.id}`);
const fileHref = (f: FileRow) => (f.kind === 'listing' ? `/dashboard/listings/${f.listingId}` : `/dashboard/transactions/${f.transactionId}`);

interface ReadyFile { kind: 'transaction' | 'listing'; id: string; address: string; date: string | null }
// The agent's first move: start the file (Relay's own forms, upload the contract or listing agreement), then send it to a coordinator.
function StartPanel({ sentTx, sentLs }: { sentTx: Set<string>; sentLs: Set<string> }) {
  const [ready, setReady] = useState<ReadyFile[] | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const out: ReadyFile[] = [];
      try {
        const [tx, ls] = await Promise.all([authFetch('/api/transactions'), authFetch('/api/listings')]);
        const txs = tx.ok ? await tx.json() : []; const lss = ls.ok ? await ls.json() : [];
        for (const t of Array.isArray(txs) ? txs : []) if (t.status !== 'Closed' && !t.archived_at && !sentTx.has(t.id)) out.push({ kind: 'transaction', id: t.id, address: t.property_address || t.file_number, date: t.closing_date ?? null });
        for (const l of Array.isArray(lss) ? lss : []) if (['preparing', 'active', 'under_offer'].includes(l.status) && !l.archived_at && !sentLs.has(l.id)) out.push({ kind: 'listing', id: l.id, address: l.property_address, date: l.planned_list_date ?? null });
      } catch { /* the buttons below still work */ }
      if (alive) setReady(out);
    })();
    return () => { alive = false; };
  }, [sentTx, sentLs]);
  return (
    <div className="space-y-4">
      <ol className="grid sm:grid-cols-3 gap-3 text-sm">
        {[['1', 'Start the file', 'Start a transaction or a listing and upload the purchase contract or listing agreement.'], ['2', 'It is sent for you', 'When you create the file it goes to a coordinator on its own, using what Relay read in your contract.'], ['3', 'Get matched', 'A vetted coordinator accepts, usually within hours, and joins the file.']].map(([n, t, b]) => (
          <li key={n} className={`${cardCls} flex gap-3`}><span className="w-7 h-7 shrink-0 rounded-full bg-[#2563eb] text-white text-sm font-bold flex items-center justify-center">{n}</span><div><p className="font-semibold text-slate-100">{t}</p><p className="text-slate-400 mt-0.5">{b}</p></div></li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-3">
        <Link href="/dashboard/transactions/new" className="px-6 py-3 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-semibold text-base transition">Start a transaction</Link>
        <Link href="/dashboard/listings?new=1" className="px-6 py-3 rounded-xl bg-[#0f1b3d] hover:bg-[#1e2d5c] text-white font-semibold text-base transition">Start a listing</Link>
      </div>
      {ready && ready.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-slate-200 mb-2">Started, not sent yet</h3>
          <ul className="grid md:grid-cols-2 gap-3">{ready.slice(0, 6).map((f) => (
            <li key={`${f.kind}-${f.id}`} className={`${cardCls} flex items-center justify-between gap-3`}>
              <div className="min-w-0"><p className="font-semibold text-slate-100 truncate">{f.address}</p><p className="text-xs text-slate-400">{f.kind === 'listing' ? 'Listing' : 'Transaction'}{f.date ? ` · ${f.kind === 'listing' ? 'list' : 'closing'} ${f.date}` : ''}</p></div>
              <Link href={`${f.kind === 'listing' ? `/dashboard/listings/${f.id}` : `/dashboard/transactions/${f.id}`}#send`} className="px-4 py-2 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold whitespace-nowrap">Review and send</Link>
            </li>
          ))}</ul>
        </div>
      )}
    </div>
  );
}

const jf = (f: FileRow) => ({ status: f.status, hasCoordinator: f.hasCoordinator, hasFile: hasFile(f), setupApproved: Boolean(f.setupApproved) });
const toneCls: Record<string, string> = { action: 'text-blue-400 font-semibold', waiting: 'text-slate-400', done: 'text-emerald-600 font-semibold', problem: 'text-red-300 font-semibold' };

// One thin segmented bar with the stage named once, instead of six labels on every tile.
function Stepper({ index }: { index: number }) {
  return (
    <div className="mt-3" aria-label={`Stage ${index + 1} of ${STAGES.length}: ${STAGES[index]}`}>
      <div className="grid grid-cols-6 gap-1">{STAGES.map((s, i) => <div key={s} className={`h-1.5 rounded-full ${i < index ? 'bg-emerald-500' : i === index ? 'bg-blue-500' : 'bg-slate-300/50'}`} />)}</div>
    </div>
  );
}

// A card that opens on hover or keyboard focus with the whole picture of one file: where it is in the journey, who is on it, what it pays,
// and how far the checklist is. It fades and slides in (no motion for people who ask for less), and never moves the tiles around it.
function Preview({ f, who, idx }: { f: FileRow; who: 'client' | 'coordinator'; idx: number }) {
  const t = f.tasks; const pct = t && t.total ? Math.round((t.done / t.total) * 100) : 0;
  const opened = f.createdAt ? new Date(f.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  const rows: [string, string][] = [
    ['Property', f.address || `${f.city}, ${f.state}`],
    ['Location', `${f.city}, ${f.state}`],
    [who === 'coordinator' ? 'Agent' : 'Coordinator', f.otherName || (who === 'client' && !f.hasCoordinator ? 'Being matched' : '—')],
    ...(who === 'coordinator' && f.clientEmail ? [['Agent email', f.clientEmail] as [string, string]] : []),
    [who === 'coordinator' ? 'Your payout' : 'Fee', money(f.amountCents)],
    ...(opened ? [['Sent', opened] as [string, string]] : []),
  ];
  return (
    <div role="presentation" className="pointer-events-none invisible absolute left-2 right-2 top-full z-30 -mt-1 translate-y-1 opacity-0 transition duration-150 ease-out motion-reduce:transition-none group-hover:pointer-events-auto group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-hover:delay-150 group-focus-within:pointer-events-auto group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 hidden md:block">
      <div className="rounded-xl border border-[#b8c4d6] bg-white p-4 shadow-xl ring-1 ring-black/5">
        <div className="grid grid-cols-[1fr_1.2fr] gap-5">
          <ol aria-label="Journey" className="space-y-1.5">
            {STAGES.map((s, i) => (
              <li key={s} className="flex items-center gap-2 text-sm">
                <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${i < idx ? 'bg-emerald-500' : i === idx ? 'bg-[#2563eb] ring-4 ring-[#2563eb]/20' : 'bg-slate-300'}`} />
                <span className={i === idx ? 'font-semibold text-slate-100' : i < idx ? 'text-slate-300' : 'text-slate-500'}>{s}</span>
              </li>
            ))}
          </ol>
          <dl className="space-y-1.5 text-sm min-w-0">
            {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-slate-500 shrink-0">{k}</dt><dd className="text-slate-100 text-right truncate">{v}</dd></div>)}
          </dl>
        </div>
        {t && t.total > 0 && (
          <div className="mt-3 border-t border-[#e2e8f0] pt-3">
            <div className="flex justify-between text-xs text-slate-400"><span>Checklist</span><span>{t.done} of {t.total} done</span></div>
            <div className="mt-1.5 h-1.5 rounded-full bg-slate-200 overflow-hidden"><div className="h-full rounded-full bg-[#2563eb] transition-[width] duration-300" style={{ width: `${pct}%` }} /></div>
          </div>
        )}
      </div>
    </div>
  );
}

function FileTile({ f, who }: { f: FileRow; who: 'client' | 'coordinator' }) {
  const j = jf(f); const idx = stageIndex(j); const step = nextStep(j, who);
  const href = hasFile(f) ? fileHref(f) : f.hasCoordinator && who === 'client' ? startHref(f) : null;
  const kd = keyDateFact(f.kind, f.keyDate, new Date().toISOString().slice(0, 10));
  const facts: [string, string, boolean?][] = [
    [kd.label, `${kd.date}${kd.when ? ` · ${kd.when}` : ''}`, kd.urgent && f.status !== 'closed'],
    [who === 'coordinator' ? 'Agent' : 'Coordinator', f.otherName || (who === 'client' && !f.hasCoordinator ? 'Finding one…' : '—')],
    [who === 'coordinator' ? 'Your payout' : 'Fee', money(f.amountCents)],
  ];
  const inner = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-slate-100 truncate">{f.address || `${f.city}, ${f.state}`}</p>
          <p className="text-xs text-slate-400 mt-0.5 truncate">{f.kind === 'listing' ? 'Listing' : 'Transaction'} · {f.dealType}{f.side ? ` · ${f.side} side` : ''} · {f.number}</p>
        </div>
        <span className="shrink-0 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold px-2.5 py-1">{STAGES[idx]}</span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-3 border-t border-[#e2e8f0] pt-3">
        {facts.map(([k, v, urgent]) => <div key={k} className="min-w-0"><dt className="text-[11px] uppercase tracking-wide text-slate-500">{k}</dt><dd className={`text-sm truncate ${urgent ? 'font-semibold text-amber-700' : 'text-slate-100'}`}>{v}</dd></div>)}
      </dl>
      <Stepper index={idx} />
      <p className={`text-sm mt-3 ${toneCls[step.tone]}`}>{step.label}</p>
      {STATUS_LABEL[f.status] && <p className="sr-only">{STATUS_LABEL[f.status]}</p>}
    </>
  );
  const body = href ? <Link href={href} className={`${cardCls} block transition-shadow duration-150 group-hover:shadow-lg group-focus-within:shadow-lg`}>{inner}</Link> : <div className={cardCls}>{inner}</div>;
  return <div className="group relative">{body}<Preview f={f} who={who} idx={idx} /></div>;
}

function Kpi({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return <div className={cardCls}><p className="text-xs text-slate-400">{label}</p><p className="text-2xl font-bold text-slate-100 mt-1">{value}</p>{sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}</div>;
}

const prettyDate = (d: string) => { const x = new Date(`${d}T12:00:00`); return Number.isNaN(x.getTime()) ? d : x.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); };

// A new file offered to a coordinator: everything needed to decide in one glance, with the answer buttons right there.
function OfferCard({ o, coord, onAccept, onPass }: { o: Offer; coord: Coord | null; onAccept: () => void; onPass: () => void }) {
  const full = Boolean(coord && coord.load >= coord.capacity);
  const off = Boolean(coord && !coord.available);
  const blocked = !coord || full || off;
  const isListing = o.kind === 'listing';
  return (
    <li className={`rounded-2xl border-2 ${isListing ? 'border-violet-500' : 'border-[#2563eb]'} bg-white p-4 shadow-sm`}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2"><span className={`text-[11px] font-bold tracking-wide uppercase rounded-full px-2.5 py-1 ${isListing ? 'bg-violet-100 text-violet-700' : 'bg-blue-100 text-[#2563eb]'}`}>{isListing ? 'Listing' : 'Transaction'}</span><span className="text-[11px] font-bold tracking-wide uppercase text-slate-500">New offer</span></span>
        <span className="text-xs font-semibold text-amber-700 bg-amber-100 rounded-full px-2.5 py-1">{timeLeft(o.expiresAt)}</span>
      </div>
      <p className="text-lg font-bold text-slate-100 mt-2">{o.city}, {o.state}</p>
      <div className="flex flex-wrap gap-1.5 mt-2">{[o.dealType, o.side ? `${o.side} side` : null, `${isListing ? 'List date' : 'Closing date'} ${prettyDate(o.keyDate)}`].filter(Boolean).map((c) => <span key={String(c)} className="text-xs text-slate-600 bg-slate-100 rounded-full px-2.5 py-1">{c}</span>)}</div>
      <div className="flex items-end justify-between mt-4">
        <div><p className="text-xs text-slate-400">Your payout</p><p className="text-2xl font-bold text-slate-100">{money(o.payoutCents)}</p></div>
        <p className="text-xs text-slate-400 text-right">In your states and deal types<br />{coord ? `Uses 1 of ${coord.capacity - coord.load} open slots` : ''}</p>
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-2 mt-4">
        <button className={`${btnCls} w-full`} disabled={blocked} onClick={onAccept}>{isListing ? 'Accept this listing' : 'Accept this file'}</button>
        <button className={btnLine} onClick={onPass}>Pass</button>
      </div>
      {blocked && <p className="text-xs text-slate-500 mt-2">{full ? 'You are at your monthly capacity.' : off ? 'Turn on availability to accept files.' : ''}</p>}
    </li>
  );
}

function TaskRow({ f, who }: { f: FileRow; who: 'client' | 'coordinator' }) {
  const s = nextStep(jf(f), who); const href = hasFile(f) ? fileHref(f) : startHref(f);
  return (
    <li>
      <Link href={href} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 hover:border-[#2563eb] hover:shadow-sm transition">
        <span aria-hidden className="mt-1.5 w-2 h-2 rounded-full bg-[#2563eb] shrink-0" />
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-100 truncate">{f.address || `${f.city}, ${f.state}`}</span><span className="block text-xs text-slate-500">{f.number} · {STAGES[stageIndex(jf(f))]}</span><span className="block text-sm text-[#2563eb] mt-0.5">{s.label}</span></span>
        <span aria-hidden className="text-slate-400 mt-1">›</span>
      </Link>
    </li>
  );
}

function NextSteps({ offers, todo, coord, onAccept, onPass }: { offers: Offer[]; todo: { f: FileRow; who: 'client' | 'coordinator' }[]; coord: Coord | null; onAccept: (id: string) => void; onPass: (id: string) => void }) {
  return (
    <aside aria-label="Your next steps" className="lg:sticky lg:top-4 space-y-4">
      <div className="flex items-baseline justify-between"><h2 className="text-lg font-bold text-slate-100">Your next steps</h2><span className="text-xs text-slate-500">{offers.length + todo.length || 'Nothing'} to do</span></div>
      {offers.length === 0 && todo.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">You are all caught up. New offers and tasks appear here.</p>}
      {offers.length > 0 && <div><h3 className="text-xs font-bold tracking-wide uppercase text-slate-500 mb-2">New offers ({offers.length})</h3><ul className="space-y-3">{offers.map((o) => <OfferCard key={o.offerId} o={o} coord={coord} onAccept={() => onAccept(o.offerId)} onPass={() => onPass(o.offerId)} />)}</ul></div>}
      {todo.length > 0 && <div><h3 className="text-xs font-bold tracking-wide uppercase text-slate-500 mb-2">Needs your action ({todo.length})</h3><ul className="space-y-2">{todo.map(({ f, who }) => <TaskRow key={f.id} f={f} who={who} />)}</ul></div>}
    </aside>
  );
}

const COORD_TOUR: TourStep[] = [
  { target: 'summary', title: 'Your numbers', body: 'Active files, what needs your action, files closing soon and your payout. They are all zero now and fill in as you work files.' },
  { target: 'offers', title: 'New offers land here', body: 'When a file matches your states and deal types, an offer appears in this panel and in your email. Each one is marked as a transaction or a listing and shows the address, deal type and your payout before you accept. Accept within 24 hours or it moves to the next coordinator.' },
  { target: 'capacity', title: 'Your pause switch', body: 'Files are offered to you automatically once you have signed. Use this to set how many files you can take each month. Switch it off any time you are full or away.' },
  { target: 'files', title: 'Accepted files live here', body: 'Each file you accept becomes a card in this section, with its checklist, documents and messages. Open it to work the file from offer to closing.' },
  { target: 'payout', title: 'Where you get paid', body: 'The payout for a file shows here once it is in progress. Transactions pay at least $190 and listings pay the amount on the offer. You are paid only on closing, within 24 hours after closing is confirmed. Paid files move to the paid total.' },
];

export default function ManagedHome() {
  const router = useRouter();
  const [coord, setCoord] = useState<Coord | null>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [tourSignal, setTourSignal] = useState(0);
  const [ready, setReady] = useState(false);
  const [applying, setApplying] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const [signFor, setSignFor] = useState<string | null>(null);
  const [needSign, setNeedSign] = useState(false);
  const [signOpen, setSignOpen] = useState(false);
  const [me, setMe] = useState<{ role: string; name: string | null; email: string | null; relayPlan: string | null; isBrokerOwner?: boolean } | null>(null);
  const [a, setA] = useState({ states: '', capacity: '3', years: '', website: '', business: '', bio: '', dealTypes: ['Resale'] as string[] });

  const load = useCallback(async () => {
    const [o, m, who] = await Promise.all([authFetch('/api/managed/offers'), authFetch('/api/managed/mine'), authFetch('/api/managed/me')]);
    if (who.ok) setMe(await who.json());
    if (o.ok) { const d = await o.json(); setCoord(d.coordinator); setOffers(d.offers); }
    if (m.ok) setFiles((await m.json()).files);
    setReady(true);
  }, []);
  useEffect(() => { const first = setTimeout(load, 0); const t = setInterval(load, 30000); return () => { clearTimeout(first); clearInterval(t); }; }, [load]);
  const coordStatus = coord?.status;
  useEffect(() => {
    if (me?.role !== 'coordinator' || (coordStatus !== 'active' && coordStatus !== 'paused')) return;
    authFetch('/api/managed/agreement').then((r) => r.json()).then((d) => setNeedSign(!d.error && !d.current)).catch(() => {});
  }, [me?.role, coordStatus]);

  const run = async (fn: () => Promise<{ ok: boolean; data: Record<string, unknown> }>, success?: string) => { setMsg(null); const r = await fn(); setMsg(r.ok ? success ?? null : String(r.data.error)); await load(); return r; };
  // Accepting takes the coordinator straight into the file, with a prompt to review it and put its dates on their calendar.
  const accept = async (offerId: string) => {
    const r = await run(() => post(`/api/managed/offers/${offerId}`, { action: 'accept' }), 'Accepted. The file is now in your account.');
    if (!r.ok && r.data.code === 'agreement') { setSignFor(offerId); return; }
    if (!r.ok || typeof r.data.requestId !== 'string') return;
    const mine = await authFetch('/api/managed/mine').then((x) => x.json()).catch(() => null);
    const hit = (mine?.files as FileRow[] | undefined)?.find((x) => x.id === r.data.requestId);
    if (hit && (hit.transactionId || hit.listingId)) router.push(`${fileHref(hit)}?review=1`);
  };
  if (!ready) return <div className="p-8 text-slate-400 text-sm">Loading…</div>;

  const clientFiles = files.filter((f) => f.role === 'client');
  const myFiles = files.filter((f) => f.role === 'coordinator');
  const isCoordinator = Boolean(coord && (coord.status === 'active' || coord.status === 'paused'));
  const open = (list: FileRow[]) => list.filter((f) => !['closed', 'cancelled'].includes(f.status));
  const closed = (list: FileRow[]) => list.filter((f) => f.status === 'closed');
  const todo = [
    ...clientFiles.filter((f) => NEEDS_ACTION(jf(f), 'client')).map((f) => ({ f, who: 'client' as const })),
    ...myFiles.filter((f) => NEEDS_ACTION(jf(f), 'coordinator')).map((f) => ({ f, who: 'coordinator' as const })),
  ];
  const step = coord ? (coord.status === 'applied' ? 0 : coord.status === 'waitlist' ? 1 : 2) : -1;
  const closingSoon = open([...clientFiles, ...myFiles]).filter((f) => { const d = (new Date(f.keyDate).getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000; return d >= 0 && d <= 14; }).length;
  const owed = open(clientFiles).reduce((n, f) => n + f.amountCents, 0);
  const earning = open(myFiles).reduce((n, f) => n + f.amountCents, 0);
  const paid = closed(myFiles).reduce((n, f) => n + f.amountCents, 0);

  const applyForm = (
    <form className={`${cardCls} grid sm:grid-cols-2 gap-3`} onSubmit={(e) => { e.preventDefault(); run(() => post('/api/managed/apply', { ...a, capacity: Number(a.capacity), years: Number(a.years) }), 'Application received. We will review it and place you on the waitlist.'); }}>
                <label className="text-xs text-slate-400">States you serve<input required className={inputCls} placeholder="NY, PA, or ALL for every state" value={a.states} onChange={(e) => setA({ ...a, states: e.target.value })} /></label>
                <label className="text-xs text-slate-400">Years of experience<input required type="number" min={0} className={inputCls} value={a.years} onChange={(e) => setA({ ...a, years: e.target.value })} /></label>
                <label className="text-xs text-slate-400">Business website<input required type="url" className={inputCls} placeholder="https://yourbusiness.com" value={a.website} onChange={(e) => setA({ ...a, website: e.target.value })} /></label>
                <label className="text-xs text-slate-400">Files per month you can take<input required type="number" min={1} max={30} className={inputCls} value={a.capacity} onChange={(e) => setA({ ...a, capacity: e.target.value })} /></label>
                <label className="text-xs text-slate-400 sm:col-span-2">Business name (optional)<input className={inputCls} value={a.business} onChange={(e) => setA({ ...a, business: e.target.value })} /></label>
                <fieldset className="sm:col-span-2 flex flex-wrap gap-4 text-sm text-slate-200">{MANAGED_DEAL_TYPES.map((d) => <label key={d} className="flex items-center gap-2"><input type="checkbox" checked={a.dealTypes.includes(d)} onChange={(e) => setA({ ...a, dealTypes: e.target.checked ? [...a.dealTypes, d] : a.dealTypes.filter((x) => x !== d) })} />{d}</label>)}</fieldset>
                <label className="text-xs text-slate-400 sm:col-span-2">About you<textarea rows={3} className={inputCls} value={a.bio} onChange={(e) => setA({ ...a, bio: e.target.value })} /></label>
                <div className="sm:col-span-2"><button className={btnCls}>Submit application</button></div>
              </form>
  );
  // A Relay account that has not applied (usually a Relay TC customer): the whole screen is the invitation to apply.
  if (me?.role === 'visitor' || (!coord && me?.role === 'coordinator')) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <header>
          <p className="text-xs font-semibold tracking-wide uppercase text-blue-400">RelayManaged coordinator network</p>
          <h1 className="text-3xl font-bold text-slate-100 mt-1">Take managed files from brokerages and agents</h1>
          <p className="text-sm text-slate-300 mt-2 max-w-2xl">You are signed in with your Relay account{me?.email ? ` (${me.email})` : ''}. Apply once and we review it by hand. If you are approved, accepted files appear in the same file screens you already use, and you are paid per file through Stripe after closing.</p>
        </header>
        <ul className="grid sm:grid-cols-3 gap-3 text-sm">
          {[['Same login', 'Your Relay email and password work here. No second account.'], ['Same workspace', 'Documents, e-sign, checklist and messages, exactly as on Relay.'], ['Paid per file', 'A flat payout per closed file, sent through Stripe.']].map(([t, b]) => <li key={t} className={cardCls}><p className="font-semibold text-slate-100">{t}</p><p className="text-slate-400 mt-1">{b}</p></li>)}
        </ul>
        {msg && <p role="status" className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-200">{msg}</p>}
        {applyForm}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-8 space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-slate-100">RelayManaged</h1>
        <p className="text-sm text-slate-400">{me?.role === 'coordinator' ? 'Every file you work, from offer to payout, in one place.' : 'Every file you hand off or work, from request to payout, in one place.'}</p>
      </header>
      {msg && <p role="status" className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-200">{msg}</p>}
      <WhatsNew files={files.map((f) => ({ id: f.id, label: f.address || `${f.city}, ${f.state}`, role: f.role === 'coordinator' ? 'coordinator' as const : 'client' as const, journey: jf(f), href: hasFile(f) ? fileHref(f) : '/dashboard/managed' }))} />
      {me?.role === 'coordinator' && coord && isCoordinator && myFiles.length === 0 && offers.length === 0 && <CoordinatorWelcome name={me.name} available={coord.available} capacity={coord.capacity} onTour={() => setTourSignal((n) => n + 1)} />}
      {me?.role === 'coordinator' && coord && isCoordinator && <GuidedTour steps={COORD_TOUR} autoStart={myFiles.length === 0 && offers.length === 0} openSignal={tourSignal} />}
      {signFor && <AgreementModal onClose={() => setSignFor(null)} onSigned={() => { const id = signFor; setSignFor(null); if (id) accept(id); }} />}
      {me?.role === 'client' && <SetupChecklist kind="agent" hasFiles={clientFiles.length > 0} approved />}
      {needSign && me?.role === 'coordinator' && isCoordinator && (
        <section aria-label="Sign your agreement" className={`${cardCls} border-l-4 !border-l-[#2563eb] flex flex-wrap items-center justify-between gap-3`}>
          <div><h2 className="text-base font-semibold text-slate-100">Sign your coordinator agreement</h2><p className="text-xs text-slate-400">Review the terms and sign with your full name. You need to sign before you can receive or accept files.</p></div>
          <button type="button" className={btnCls} onClick={() => setSignOpen(true)}>Review and sign</button>
        </section>
      )}
      {signOpen && <AgreementModal onClose={() => setSignOpen(false)} onSigned={() => { setSignOpen(false); setNeedSign(false); load(); }} />}
      {me?.role === 'coordinator' && coord && <SetupChecklist kind="coordinator" hasFiles={myFiles.length > 0} approved={isCoordinator} />}

      <section aria-label="Summary" data-tour="summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="Active files" value={open([...clientFiles, ...myFiles]).length} sub={`${closed([...clientFiles, ...myFiles]).length} closed`} />
        <Kpi label="Needs your action" value={todo.length + offers.length} sub={offers.length ? `${offers.length} open offer${offers.length === 1 ? '' : 's'}` : 'All caught up'} />
        <Kpi label="Closing in 14 days" value={closingSoon} />
        <div data-tour="payout">{isCoordinator || myFiles.length > 0
          ? <Kpi label="Payout in progress" value={money(earning)} sub={`${money(paid)} paid so far`} />
          : <Kpi label="Fees in progress" value={money(owed)} sub="Billed after closing" />}</div>
      </section>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_21rem] gap-8 items-start">
      <div className="space-y-8 min-w-0 lg:order-1">
      {/* Agents and brokers start files and hand them off. A coordinator only receives files, so they never see the start or send steps. */}
      {(me?.role !== 'coordinator' || open(clientFiles).length > 0) && (
      <section aria-label="Your files">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h2 className="text-lg font-bold text-slate-100">Files you handed off</h2>
        </div>
        {me?.role !== 'coordinator' && (isFeatureOnClient('managed_handoff')
          ? <div className="mb-4">{me?.isBrokerOwner ? <HandOffPicker onDone={(m) => { setMsg(m); load(); }} /> : <StartPanel sentTx={new Set(clientFiles.map((f) => f.transactionId).filter(Boolean) as string[])} sentLs={new Set(clientFiles.map((f) => f.listingId).filter(Boolean) as string[])} />}</div>
          : <div className={`${cardCls} mb-4`}><p className="text-sm text-slate-300 max-w-2xl">Hand-offs to coordinators open soon. We are building the coordinator network first. Coordinators can apply below.</p></div>)}
        {open(clientFiles).length === 0 && me?.role !== 'coordinator' && isFeatureOnClient('managed_handoff') && <p className={`${cardCls} text-sm text-slate-400`}>Nothing sent yet. Start a file above and it goes to a coordinator.</p>}
        <div className="grid md:grid-cols-2 gap-3 items-start">{open(clientFiles).map((f) => <FileTile key={f.id} f={f} who="client" />)}</div>
      </section>
      )}

      {(me?.role !== 'client') && <section aria-label="Coordinator work" data-tour="files">
        <h2 className="text-lg font-bold text-slate-100 mb-3">Coordinator work</h2>
        {!coord && !applying && (
          <div className={cardCls}><p className="text-sm text-slate-300 max-w-2xl">Independent coordinators receive managed files from brokerages and agents. You work them in the same file screens as your own deals, and you are paid per file after closing.</p><button className={`${btnCls} mt-3`} onClick={() => setApplying(true)}>Apply as a coordinator</button></div>
        )}
        {!coord && applying && applyForm}
        {coord && !isCoordinator && (
          <div className={cardCls}>
            <ol className="grid grid-cols-3 gap-2 mb-3">{TRACK.map((t, i) => <li key={t}><div className={`h-1.5 rounded-full mb-1 ${i <= step ? 'bg-blue-500' : 'bg-slate-300/50'}`} /><span className={`text-xs ${i === step ? 'text-slate-100 font-semibold' : 'text-slate-500'}`}>{t}</span></li>)}</ol>
            <p className="text-sm text-slate-300">{coord.status === 'declined' ? 'We are not able to offer a place right now.' : coord.status === 'waitlist' ? 'You are approved and on the waitlist. Files are offered to active coordinators first. Volume varies by state and season, and nothing is guaranteed.' : 'We are reviewing your application.'}</p>
          </div>
        )}
        {coord && isCoordinator && (
          <>
            <div data-tour="capacity" className={`${cardCls} flex flex-wrap items-center justify-between gap-3 mb-4`}>
              <CapacityControl status={coord.status} available={coord.available} capacity={coord.capacity} load={coord.load} onChanged={load} />
            </div>
            {myFiles.length === 0
              ? <p className={`${cardCls} text-sm text-slate-400`}>Accepted files show up here as cards. Each opens in your normal Transactions and Listings, with the RelayManaged journey at the top.</p>
              : <div className="grid md:grid-cols-2 gap-3 items-start">{open(myFiles).map((f) => <FileTile key={f.id} f={f} who="coordinator" />)}</div>}
          </>
        )}
      </section>}

      {closed([...clientFiles, ...myFiles]).length > 0 && (
        <section aria-label="History">
          <button className="text-sm font-semibold text-blue-400" onClick={() => setShowClosed((v) => !v)} aria-expanded={showClosed}>{showClosed ? 'Hide' : 'Show'} closed files ({closed([...clientFiles, ...myFiles]).length})</button>
          {showClosed && <div className="grid md:grid-cols-2 gap-3 mt-3">{closed(clientFiles).map((f) => <FileTile key={f.id} f={f} who="client" />)}{closed(myFiles).map((f) => <FileTile key={f.id} f={f} who="coordinator" />)}</div>}
        </section>
      )}
      </div>
      <div className="lg:order-2" data-tour="offers"><NextSteps offers={offers} todo={todo} coord={coord} onAccept={(id) => accept(id)} onPass={(id) => run(() => post(`/api/managed/offers/${id}`, { action: 'decline' }))} /></div>
      </div>
    </div>
  );
}
