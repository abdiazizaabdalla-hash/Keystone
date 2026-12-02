'use client';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { STATUS_LABEL, btnCls, btnLine, cardCls, inputCls, money, post } from './shared';

interface Req { id: string; number: string; kind: string; transaction_id: string | null; listing_id: string | null; city: string; state: string; deal_type: string; key_date: string; status: string; tc_user_id: string | null; payer_type: string; payer_user_id: string; fee_cents: number; payout_cents: number; retention_cents: number; disputed: boolean; paused: boolean; created_at: string }
interface Coord { user_id: string; email: string | null; name: string | null; status: string; states: string[]; deal_types: string[]; monthly_capacity: number; years_experience: number; website: string | null; business_name: string | null; bio: string | null; available: boolean; load: number }
interface Ledger { id: string; request_id: string; kind: string; amount_cents: number; status: string; stripe_ref: string | null; message: string | null; created_at: string }
interface Audit { id: number; at: string; actor: string; action: string; target: string | null; detail: string | null }
function PricingForm({ r, onSave }: { r: { fee_cents: number; payout_cents: number; retention_cents: number }; onSave: (v: { feeCents: number; payoutCents: number; retentionCents: number }) => void }) {
  const [v, setV] = useState({ fee: String(r.fee_cents / 100), payout: String(r.payout_cents / 100), retention: String(r.retention_cents / 100) });
  const c = (x: string) => Math.round(Number(x) * 100);
  const field = (k: 'fee' | 'payout' | 'retention', label: string) => <label className="text-[11px] text-slate-400">{label}<input type="number" min={0} className={`${inputCls} !w-20 !py-1`} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>;
  return <span className="flex items-end gap-2">{field('fee', 'Fee $')}{field('payout', 'Payout $')}{field('retention', 'Retention $')}<button className={btnLine} onClick={() => onSave({ feeCents: c(v.fee), payoutCents: c(v.payout), retentionCents: c(v.retention) })}>Save pricing</button></span>;
}

const TABS = ['Files', 'Coordinators', 'Money', 'Audit'] as const;

export default function ManagedAdmin() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Files');
  const [d, setD] = useState<{ requests: Req[]; coordinators: Coord[]; ledger: Ledger[]; audit: Audit[] } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [cs, setCs] = useState('applied');
  const [filter, setFilter] = useState('all');
  const load = useCallback(async () => { const r = await authFetch('/api/admin/managed'); if (r.ok) setD(await r.json()); else setMsg('Could not load.'); }, []);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);
  const act = async (body: Record<string, unknown>, ok = 'Saved.') => { const r = await post('/api/admin/managed', body); setMsg(r.ok ? ok : String(r.data.error)); await load(); };
  if (!d) return <div className="p-8 text-slate-400 text-sm">{msg ?? 'Loading…'}</div>;

  const active = d.coordinators.filter((c) => c.status === 'active');
  const name = (id: string | null) => { const c = d.coordinators.find((x) => x.user_id === id); return c ? c.name || c.email || id : '—'; };
  const open = d.requests.filter((r) => !['closed', 'cancelled'].includes(r.status));
  const reqs = d.requests.filter((r) => filter === 'all' ? true : filter === 'attention' ? r.status === 'unfilled' || r.disputed || r.paused : filter === 'open' ? open.includes(r) : !open.includes(r));
  const owed = d.ledger.filter((l) => l.kind === 'payout' && l.status === 'waiting').reduce((n, l) => n + l.amount_cents, 0);

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-8 space-y-6">
      <div><h1 className="text-2xl font-bold text-slate-100">RelayManaged admin</h1><p className="text-sm text-slate-400">{open.length} open files · {active.length} active coordinators · {d.coordinators.filter((c) => c.status === 'applied').length} applications · {money(owed)} in payouts waiting on Stripe setup</p></div>
      {msg && <p role="status" className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-2 text-sm text-blue-200">{msg}</p>}
      <div className="flex gap-2" role="tablist">{TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`px-3 py-1.5 rounded-lg text-sm ${tab === t ? 'bg-blue-500 text-white font-semibold' : 'text-slate-300 hover:bg-white/5'}`}>{t}</button>)}</div>

      {tab === 'Files' && (
        <>
          <div className="flex gap-2 text-xs">{['all', 'attention', 'open', 'closed'].map((f) => <button key={f} onClick={() => setFilter(f)} className={`px-2.5 py-1 rounded-full ${filter === f ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-slate-200'}`}>{f}</button>)}</div>
          <div className="space-y-3">{reqs.map((r) => (
            <div key={r.id} className={cardCls}>
              <div className="flex flex-wrap justify-between gap-2"><p className="font-semibold text-slate-100">{r.number} · {r.city}, {r.state} <span className="text-xs font-normal text-slate-400">{r.kind} · {r.deal_type} · key date {r.key_date} · billed to {r.payer_type}</span></p><span className="text-sm text-slate-200">{STATUS_LABEL[r.status]}{r.disputed ? ' · disputed' : ''}{r.paused ? ' · paused' : ''}</span></div>
              <p className="text-xs text-slate-400 mt-1">Coordinator: {name(r.tc_user_id)} · fee {money(r.fee_cents)} · payout {money(r.payout_cents)} · margin {money(r.fee_cents - r.payout_cents)}</p>
              {!['closed', 'cancelled'].includes(r.status) && (
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <select className={`${inputCls} !w-64`} defaultValue="" onChange={(e) => e.target.value && act({ action: 'assign', requestId: r.id, tcUserId: e.target.value }, 'Assigned.')} aria-label={`Assign ${r.number}`}>
                    <option value="" disabled>{r.tc_user_id ? 'Reassign to…' : 'Assign to…'}</option>
                    {active.filter((c) => c.user_id !== r.tc_user_id).map((c) => <option key={c.user_id} value={c.user_id}>{c.name || c.email} · {c.states.join('/')} · {c.load}/{c.monthly_capacity}</option>)}
                  </select>
                  {!r.tc_user_id && <button className={btnLine} onClick={() => act({ action: 'reoffer', requestId: r.id }, 'New round of offers sent.')}>Fresh round of offers</button>}
                  <button className={btnLine} onClick={() => act({ action: 'flags', requestId: r.id, disputed: !r.disputed }, r.disputed ? 'Dispute cleared.' : 'Marked disputed. Payment is held.')}>{r.disputed ? 'Clear dispute' : 'Mark disputed'}</button>
                  <button className={btnLine} onClick={() => act({ action: 'flags', requestId: r.id, paused: !r.paused })}>{r.paused ? 'Resume auto-confirm' : 'Pause auto-confirm'}</button>
                  {r.status === 'awaiting_confirmation' && <button className={btnLine} onClick={() => act({ action: 'settle', requestId: r.id }, 'Checked for settlement.')}>Run settlement check</button>}
                  <PricingForm r={r} onSave={(v) => act({ action: 'pricing', requestId: r.id, ...v }, 'Pricing saved.')} />
                  <button className={btnLine} onClick={() => { if (window.confirm('Cancel this file?')) act({ action: 'cancel', requestId: r.id }, 'Cancelled.'); }}>Cancel</button>
                </div>
              )}
            </div>
          ))}{reqs.length === 0 && <p className={`${cardCls} text-sm text-slate-400`}>Nothing here.</p>}</div>
        </>
      )}

      {tab === 'Coordinators' && (
        <>
          <div className="flex gap-2 text-xs">{['applied', 'waitlist', 'active', 'paused', 'declined'].map((s) => <button key={s} onClick={() => setCs(s)} className={`px-2.5 py-1 rounded-full ${cs === s ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-slate-200'}`}>{s} {d.coordinators.filter((c) => c.status === s).length}</button>)}</div>
          <div className="space-y-3">{d.coordinators.filter((c) => c.status === cs).map((c) => (
            <div key={c.user_id} className={cardCls}>
              <div className="flex flex-wrap justify-between gap-3">
                <div><p className="font-semibold text-slate-100">{c.name || c.email} <span className="text-sm font-normal text-slate-400">· {c.years_experience} yrs</span></p><p className="text-xs text-slate-400">{c.email}{c.business_name ? ` · ${c.business_name}` : ''}</p>
                  {c.website && <a href={/^https?:/.test(c.website) ? c.website : `https://${c.website}`} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-300 hover:underline">{c.website}</a>}
                  <p className="text-xs text-slate-400 mt-1">{c.states.join(', ')} · {c.deal_types.join(', ') || 'all types'} · {c.load}/{c.monthly_capacity} this month</p>{c.bio && <p className="text-sm text-slate-300 mt-2 max-w-xl">{c.bio}</p>}</div>
                <div className="flex flex-wrap gap-2 items-start">
                  {c.status === 'applied' && <><button className={btnCls} onClick={() => act({ action: 'coordinator_status', userId: c.user_id, status: 'waitlist' }, 'Approved to the waitlist.')}>Approve to waitlist</button><button className={btnLine} onClick={() => act({ action: 'coordinator_status', userId: c.user_id, status: 'declined' })}>Decline</button></>}
                  {c.status === 'waitlist' && <button className={btnCls} onClick={() => act({ action: 'coordinator_status', userId: c.user_id, status: 'active' }, 'Activated. They can now receive offers.')}>Activate</button>}
                  {c.status === 'active' && <button className={btnLine} onClick={() => act({ action: 'coordinator_status', userId: c.user_id, status: 'paused' })}>Pause</button>}
                  {c.status === 'paused' && <button className={btnCls} onClick={() => act({ action: 'coordinator_status', userId: c.user_id, status: 'active' })}>Reactivate</button>}
                  {c.status === 'declined' && <button className={btnLine} onClick={() => act({ action: 'coordinator_status', userId: c.user_id, status: 'waitlist' })}>Move to waitlist</button>}
                </div>
              </div>
            </div>
          ))}</div>
        </>
      )}

      {tab === 'Money' && (
        <div className="space-y-3">
          <p className="text-sm text-slate-400">Every invoice and payout, one line each. Payouts marked waiting are released automatically once the coordinator finishes Stripe setup (daily job).</p>
          <div className={`${cardCls} !p-0 overflow-x-auto`}><table className="w-full text-sm min-w-[40rem]"><thead className="text-xs text-slate-500 text-left"><tr><th className="p-3">When</th><th className="p-3">File</th><th className="p-3">Type</th><th className="p-3">Amount</th><th className="p-3">Status</th><th className="p-3">Stripe</th></tr></thead><tbody className="divide-y divide-white/10 text-slate-300">
            {d.ledger.map((l) => <tr key={l.id}><td className="p-3">{l.created_at.slice(0, 10)}</td><td className="p-3">{d.requests.find((r) => r.id === l.request_id)?.number}</td><td className="p-3">{l.kind}</td><td className="p-3">{money(l.amount_cents)}</td><td className="p-3">{l.status}{l.message ? ` · ${l.message}` : ''}</td><td className="p-3 text-xs">{l.stripe_ref ?? '—'}</td></tr>)}
            {d.ledger.length === 0 && <tr><td className="p-3 text-slate-500" colSpan={6}>Nothing settled yet.</td></tr>}
          </tbody></table></div>
        </div>
      )}

      {tab === 'Audit' && <div className={`${cardCls} !p-0 overflow-x-auto`}><table className="w-full text-sm min-w-[40rem]"><tbody className="divide-y divide-white/10 text-slate-300">{d.audit.map((a) => <tr key={a.id}><td className="p-3 whitespace-nowrap">{a.at.slice(0, 16).replace('T', ' ')}</td><td className="p-3">{a.actor}</td><td className="p-3"><code className="text-xs">{a.action}</code></td><td className="p-3">{a.target}</td><td className="p-3">{a.detail}</td></tr>)}</tbody></table></div>}
    </div>
  );
}
