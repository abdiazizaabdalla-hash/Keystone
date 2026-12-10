'use client';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import type { Report } from '@/lib/managed/report';
import MoneyInput from '@/components/MoneyInput';
import { formatPhoneNumber } from '@/lib/formatPhone';
import { COORD_FIELDS, CONSULT_FIELDS, CONSULT_ROLES } from '@/lib/managed-site/leads';
import { STATUS_LABEL, btnCls, btnLine, cardCls, inputCls, money, post } from './shared';

interface Req { id: string; number: string; kind: string; transaction_id: string | null; listing_id: string | null; city: string; state: string; deal_type: string; key_date: string; status: string; tc_user_id: string | null; payer_type: string; payer_user_id: string; fee_cents: number; payout_cents: number; retention_cents: number; disputed: boolean; paused: boolean; created_at: string }
interface Coord { user_id: string; email: string | null; name: string | null; status: string; states: string[]; deal_types: string[]; monthly_capacity: number; years_experience: number; website: string | null; business_name: string | null; bio: string | null; available: boolean; load: number; agreement?: { name: string; at: string; version: string; licensed?: boolean; license?: { state: string; number: string; broker: string } } | null; relay?: { plan: string | null; deals: number; closed: number; since: string | null } }
interface Ledger { id: string; request_id: string; kind: string; amount_cents: number; status: string; stripe_ref: string | null; message: string | null; created_at: string }
interface Audit { id: number; at: string; actor: string; action: string; target: string | null; detail: string | null }
function PricingForm({ r, onSave }: { r: { fee_cents: number; payout_cents: number; retention_cents: number }; onSave: (v: { feeCents: number; payoutCents: number; retentionCents: number }) => void }) {
  const [v, setV] = useState({ fee: String(r.fee_cents / 100), payout: String(r.payout_cents / 100), retention: String(r.retention_cents / 100) });
  const c = (x: string) => Math.round(Number(x) * 100);
  const field = (k: 'fee' | 'payout' | 'retention', label: string) => <label className="text-[11px] text-slate-400">{label}<MoneyInput className={`${inputCls} !w-28 !py-1`} value={v[k]} onValueChange={(x) => setV({ ...v, [k]: x })} /></label>;
  return <span className="flex items-end gap-2">{field('fee', 'Fee')}{field('payout', 'Payout')}{field('retention', 'Retention')}<button className={btnLine} onClick={() => onSave({ feeCents: c(v.fee), payoutCents: c(v.payout), retentionCents: c(v.retention) })}>Save pricing</button></span>;
}

interface PricingRow { payer_user_id: string; email: string | null; fee_cents: number; payout_cents: number; retention_cents: number; note: string | null }
function CustomerPricing({ rows, onSave }: { rows: PricingRow[]; onSave: (v: { payerEmail: string; feeCents: number; payoutCents: number; retentionCents: number; note: string }) => void }) {
  const [v, setV] = useState({ email: '', fee: '500', payout: '190', retention: '0', note: '' });
  const c = (x: string) => Math.round(Number(x) * 100);
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-400">Default is a $500 fee and a $190 payout per transaction (listings pay the coordinator $90). Set a different fee, payout and retention (held back for later) for one agent or brokerage. It applies to new files from them; files already requested keep their price.</p>
      <form className={`${cardCls} grid sm:grid-cols-6 gap-3`} onSubmit={(e) => { e.preventDefault(); onSave({ payerEmail: v.email, feeCents: c(v.fee), payoutCents: c(v.payout), retentionCents: c(v.retention), note: v.note }); }}>
        <label className="text-xs text-slate-400 sm:col-span-2">Customer email<input required type="email" className={inputCls} value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></label>
        <label className="text-xs text-slate-400">Fee<MoneyInput required className={inputCls} value={v.fee} onValueChange={(x) => setV({ ...v, fee: x })} /></label>
        <label className="text-xs text-slate-400">Payout<MoneyInput required className={inputCls} value={v.payout} onValueChange={(x) => setV({ ...v, payout: x })} /></label>
        <label className="text-xs text-slate-400">Retention<MoneyInput className={inputCls} value={v.retention} onValueChange={(x) => setV({ ...v, retention: x })} /></label>
        <div className="flex items-end"><button className={btnCls}>Save</button></div>
        <label className="text-xs text-slate-400 sm:col-span-6">Note (optional)<input className={inputCls} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} /></label>
      </form>
      <div className={`${cardCls} !p-0 overflow-x-auto`}><table className="w-full text-sm min-w-[36rem]"><thead className="text-xs text-slate-500 text-left"><tr><th className="p-3">Customer</th><th className="p-3">Fee</th><th className="p-3">Payout</th><th className="p-3">Retention</th><th className="p-3">Note</th></tr></thead><tbody className="divide-y divide-white/10 text-slate-300">
        {rows.map((r) => <tr key={r.payer_user_id}><td className="p-3">{r.email ?? r.payer_user_id.slice(0, 8)}</td><td className="p-3">{money(r.fee_cents)}</td><td className="p-3">{money(r.payout_cents)}</td><td className="p-3">{money(r.retention_cents)}</td><td className="p-3">{r.note}</td></tr>)}
        {rows.length === 0 && <tr><td className="p-3 text-slate-500" colSpan={5}>Everyone is on the default price.</td></tr>}
      </tbody></table></div>
    </div>
  );
}

const TABS = ['Files', 'Coordinators', 'Leads', 'Money', 'Reports', 'Pricing', 'Audit'] as const;
interface Lead { id: string; kind: string; name: string; email: string; phone: string | null; role: string | null; data: Record<string, string>; status: string; created_at: string }

export default function ManagedAdmin() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Files');
  const [openLead, setOpenLead] = useState<string | null>(null);
  const [d, setD] = useState<{ leads: Lead[]; requests: Req[]; coordinators: Coord[]; ledger: Ledger[]; audit: Audit[]; report: Report; pricing: PricingRow[] } | null>(null);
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
  const invite = async (leadId: string) => {
    setMsg('Sending invite…');
    const r = await post('/api/admin/managed', { action: 'lead_invite', leadId });
    if (!r.ok) setMsg(String(r.data.error || 'Could not send the invite.'));
    else if (r.data.emailSent) setMsg(`Approved. An email with a link to set up their account was sent to ${String(r.data.email)}.`);
    else setMsg(`Approved and the account is ready, but the email did not send. Send them this link yourself: ${String(r.data.link)}`);
    await load();
  };
  const newLeads = d.leads.filter((l) => l.status === 'new').length;
  const newApps = d.coordinators.filter((c) => c.status === 'applied').length;
  const owed = d.ledger.filter((l) => l.kind === 'payout' && l.status === 'waiting').reduce((n, l) => n + l.amount_cents, 0);

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-8 space-y-6">
      <div><h1 className="text-2xl font-bold text-slate-100">RelayManaged admin</h1><p className="text-sm text-slate-400">{open.length} open files · {active.length} active coordinators · {newApps} applications · {newLeads} new leads · {money(owed)} in payouts waiting on Stripe setup</p></div>
      {msg && <p role="status" className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-2 text-sm text-blue-200">{msg}</p>}
      <div className="flex gap-2" role="tablist">{TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`px-3 py-1.5 rounded-lg text-sm ${tab === t ? 'bg-blue-500 text-white font-semibold' : 'text-slate-300 hover:bg-white/5'}`}>{t}{t === 'Leads' && newLeads > 0 && <span className="ml-1.5 rounded-full bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5" aria-label={`${newLeads} new`}>{newLeads}</span>}</button>)}</div>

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
                  {c.relay && <p className="text-xs mt-1"><span className="inline-block rounded-full bg-[#e8f0ff] text-[#1d4ed8] px-2 py-0.5 font-semibold">Relay customer{c.relay.plan ? ` · ${c.relay.plan}` : ''}</span> <span className="text-slate-400">{c.relay.deals} deals on Relay, {c.relay.closed} closed{c.relay.since ? ` · member since ${new Date(c.relay.since).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}` : ''}</span></p>}
                  {c.website && <a href={/^https?:/.test(c.website) ? c.website : `https://${c.website}`} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-300 hover:underline">{c.website}</a>}
                  <p className="text-xs mt-1">{c.agreement ? <><span className="inline-block rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 font-semibold">Agreement signed · {c.agreement.name} · {new Date(c.agreement.at).toLocaleDateString('en-US')}</span>{c.agreement.licensed === false && <span className="ml-2 text-slate-400">No licence</span>}{c.agreement.license && <span className="ml-2 text-slate-400">Licence {c.agreement.license.state} {c.agreement.license.number} · broker {c.agreement.license.broker}</span>}</> : <span className="inline-block rounded-full bg-amber-50 text-amber-700 px-2 py-0.5 font-semibold">Agreement not signed</span>}</p>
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

      {tab === 'Leads' && (
        <div className="space-y-3">
          <p className="text-sm text-slate-400">From the Careers and Contact forms on relaymanaged.com. Invite a coordinator lead to sign in and apply with their Relay login.</p>
          {d.leads.length === 0 && <p className={`${cardCls} text-sm text-slate-400`}>No submissions yet.</p>}
          {d.leads.map((l) => {
            const fields = l.kind === 'coordinator' ? COORD_FIELDS : CONSULT_FIELDS;
            const isOpen = openLead === l.id;
            const show = (name: string, v: string) => name === 'phone' ? formatPhoneNumber(v) : v;
            const known = new Set(fields.map((f) => f.name));
            const extra = Object.entries(l.data).filter(([k, v]) => v && !known.has(k) && k !== 'role');
            return (
              <div key={l.id} className={`${cardCls} ${l.status === 'new' ? '!border-blue-400/60' : ''}`}>
                <div className="flex flex-wrap justify-between gap-3">
                  <button type="button" onClick={() => setOpenLead(isOpen ? null : l.id)} aria-expanded={isOpen} className="min-w-0 flex-1 text-left !bg-transparent !border-0 !p-0 !text-inherit">
                    <p className="font-semibold text-slate-100">{l.name} {l.status === 'new' && <span className="text-[10px] font-bold rounded-full bg-red-500 text-white px-1.5 py-0.5 mr-1">NEW</span>}<span className="text-xs font-semibold rounded-full bg-[#e8f0ff] text-[#1d4ed8] px-2 py-0.5 ml-1">{l.kind === 'coordinator' ? 'Coordinator interest' : `Consultation${l.role ? ` · ${CONSULT_ROLES.find((r) => r.value === l.role)?.label ?? l.role}` : ''}`}</span></p>
                    <p className="text-xs text-slate-400">{l.email}{l.phone ? ` · ${formatPhoneNumber(l.phone)}` : ''} · {new Date(l.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</p>
                    <p className="text-sm text-slate-300 mt-2 max-w-2xl">{l.kind === 'coordinator' ? [l.data.states && `States: ${l.data.states}`, l.data.years && `${l.data.years} yrs`, l.data.capacity && `capacity ${l.data.capacity}/mo`, l.data.types].filter(Boolean).join(' · ') : [l.data.company, l.data.agents && `${l.data.agents} agents`].filter(Boolean).join(' · ')}</p>
                    <p className="text-xs text-[#2563eb] font-semibold mt-1">{isOpen ? 'Hide full application' : l.kind === 'coordinator' ? 'View full application' : 'View full request'}</p>
                  </button>
                  <div className="flex flex-wrap gap-1.5 items-start text-xs">{['new', 'contacted', 'invited', 'closed'].map((st) => <button key={st} onClick={() => act({ action: 'lead_status', leadId: l.id, status: st }, 'Saved.')} className={l.status === st ? 'px-2.5 py-1 rounded-full !bg-[#2563eb] !text-white font-semibold' : 'px-2.5 py-1 rounded-full !bg-white !text-[#334155] border !border-[#94a3b8]'}>{st}</button>)}</div>
                </div>
                {isOpen && (
                  <div className="mt-4 pt-4 border-t border-white/10">
                    <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
                      {[['Name', l.name], ['Email', l.email], ...fields.filter((f) => !['name', 'email'].includes(f.name)).map((f): [string, string] => [f.label.replace(/ \(optional\)/, ''), show(f.name, l.data[f.name] ?? '')]), ...extra.map(([k, v]): [string, string] => [k, v])].map(([label, v]) => (
                        <div key={label} className={String(v).length > 60 ? 'sm:col-span-2' : ''}><dt className="text-xs text-slate-400">{label}</dt><dd className="text-slate-200 whitespace-pre-wrap break-words">{v || '—'}</dd></div>
                      ))}
                      <div><dt className="text-xs text-slate-400">Submitted</dt><dd className="text-slate-200">{new Date(l.created_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</dd></div>
                    </dl>
                    <div className="flex flex-wrap gap-2 mt-4">{l.kind === 'coordinator' && <button type="button" className={btnCls} onClick={() => invite(l.id)}>{l.status === 'invited' ? 'Resend invite email' : 'Approve and send invite'}</button>}<a className={btnLine} href={`mailto:${l.email}`}>Reply by email</a>{l.phone && <a className={btnLine} href={`tel:${l.phone}`}>Call</a>}</div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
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

      {tab === 'Reports' && (
        <div className="space-y-4">
          {d.report.waitingPayoutCents > 0 && (
            <div className={`${cardCls} flex flex-wrap items-center gap-3`}>
              <p className="flex-1 min-w-56 text-sm text-slate-300">{money(d.report.waitingPayoutCents)} in payouts are waiting: a coordinator has not connected Stripe, or the payout balance needs funding. Fund the balance in Stripe, then release them.</p>
              <button className={btnCls} onClick={async () => { const r = await post('/api/managed/payments', { action: 'release', all: true }); setMsg(r.ok ? `${r.data.released} sent, ${r.data.stillWaiting} still waiting.` : String(r.data.error)); await load(); }}>Release waiting payouts</button>
            </div>
          )}
          <div className="grid sm:grid-cols-4 gap-3">
            {[['Invoiced', money(d.report.invoicedCents)], ['Paid to coordinators', money(d.report.paidOutCents)], ['Margin', money(d.report.marginCents)], ['Payouts waiting', money(d.report.waitingPayoutCents)]].map(([k, v]) => <div key={k} className={cardCls}><p className="text-xs text-slate-400">{k}</p><p className="text-xl font-bold text-slate-100">{v}</p></div>)}
          </div>
          <div className={cardCls}><p className="text-sm text-slate-300">Average time to a coordinator accepting: <strong>{d.report.avgHoursToAccept === null ? 'no data yet' : `${d.report.avgHoursToAccept} hours`}</strong></p>
            <p className="text-sm text-slate-300 mt-2">Files by status: {Object.entries(d.report.byStatus).map(([k, n]) => `${STATUS_LABEL[k] ?? k} ${n}`).join(' · ') || 'none yet'}</p></div>
          <div className={`${cardCls} !p-0 overflow-x-auto`}><table className="w-full text-sm min-w-[32rem]"><thead className="text-xs text-slate-500 text-left"><tr><th className="p-3">Coordinator</th><th className="p-3">Files</th><th className="p-3">Closed</th><th className="p-3">Earned</th></tr></thead><tbody className="divide-y divide-white/10 text-slate-300">
            {d.report.perCoordinator.map((c) => { const co = d.coordinators.find((x) => x.user_id === c.tcUserId); return <tr key={c.tcUserId}><td className="p-3">{co?.name || co?.email || c.tcUserId.slice(0, 8)}</td><td className="p-3">{c.files}</td><td className="p-3">{c.closed}</td><td className="p-3">{money(c.earnedCents)}</td></tr>; })}
            {d.report.perCoordinator.length === 0 && <tr><td className="p-3 text-slate-500" colSpan={4}>No assigned files yet.</td></tr>}
          </tbody></table></div>
        </div>
      )}

      {tab === 'Pricing' && <CustomerPricing rows={d.pricing} onSave={(v) => act({ action: 'payer_pricing', ...v }, 'Customer pricing saved.')} />}

      {tab === 'Audit' && <div className={`${cardCls} !p-0 overflow-x-auto`}><table className="w-full text-sm min-w-[40rem]"><tbody className="divide-y divide-white/10 text-slate-300">{d.audit.map((a) => <tr key={a.id}><td className="p-3 whitespace-nowrap">{a.at.slice(0, 16).replace('T', ' ')}</td><td className="p-3">{a.actor}</td><td className="p-3"><code className="text-xs">{a.action}</code></td><td className="p-3">{a.target}</td><td className="p-3">{a.detail}</td></tr>)}</tbody></table></div>}
    </div>
  );
}
