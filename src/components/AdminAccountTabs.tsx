'use client';

import { Fragment, useState } from 'react';
import { getPlan } from '@/lib/plans';
import AdminUserProfile from '@/components/AdminUserProfile';

// The Agents and Brokerages tabs of the Admin panel. The page owns the data and the actions; these only lay it out.

export interface AdminRosterRow {
  id: string | null;
  email: string;
  status: string;
  open_deals: number;
  closed_deals: number;
  last_sign_in_at: string | null;
}

export interface AdminAgentRow {
  id: string;
  email: string;
  source: 'self_serve' | 'brokerage' | 'granted';
  plan: string;
  created_at: string;
  last_active_at: string | null;
  last_active_what?: string | null;
  suspended: boolean;
  flag?: { note: string; at: string | null } | null;
  open_deals: number;
  closed_deals: number;
  member_of: string | null;
  trial?: { applies: boolean; expired: boolean; trialEndsAt: string | null } | null;
  subscription_status?: string | null;
  ai_reads?: number;
  workspace_trial_ends_at?: string | null;
  /** Only self-serve agents are ordinary accounts with their own plan; workspace agents are handled separately. */
  isAccount: boolean;
}

export interface AdminBrokerageRow {
  id: string;
  email: string;
  tier: 'basic' | 'pro';
  status: string | null;
  plan: string;
  created_at: string;
  last_active_at: string | null;
  suspended: boolean;
  flag?: { note: string; at: string | null } | null;
  subscription_status?: string | null;
  pilot_ends_on: string | null;
  converted_on: string | null;
  extra_seats: number;
  seats_joined: number;
  seats_invited: number;
  open_deals: number;
  closed_deals: number;
  roster: AdminRosterRow[];
}

interface Actions {
  busyId: string | null;
  onSuspend: (u: { id: string; email: string; suspended?: boolean }) => void;
  onDelete: (u: { id: string; email: string }) => void;
  onFlag: (id: string, email: string, flagged: boolean) => void;
}

const th = 'px-4 py-3 text-left text-sm font-semibold text-slate-300';
const td = 'px-4 py-3 text-sm text-slate-300 align-top';
const date = (v: string | null | undefined) => (v ? new Date(v).toLocaleDateString() : '—');
const btn = 'px-3 py-1.5 rounded-md text-xs font-medium transition disabled:opacity-50';
const SUB_BADGE: Record<string, string> = { active: 'bg-green-900/30 text-green-300', trialing: 'bg-blue-900/30 text-blue-300', past_due: 'bg-amber-900/30 text-amber-300', canceled: 'bg-red-900/30 text-red-300', unpaid: 'bg-red-900/30 text-red-300' };

function Stat({ label, value, tone = 'text-blue-400' }: { label: string; value: string | number; tone?: string }) {
  return (
    <div className="bg-gradient-to-br from-slate-700 to-slate-800 border border-slate-600 rounded-lg p-5">
      <div className="text-sm text-slate-400 mb-1">{label}</div>
      <div className={`text-3xl font-bold ${tone}`}>{value}</div>
    </div>
  );
}

function Flags({ suspended, flag }: { suspended: boolean; flag?: { note: string } | null }) {
  return (
    <>
      {suspended && <span className="inline-block mt-1 mr-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-900/30 text-red-300">Suspended</span>}
      {flag && <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-900/40 text-amber-300" title={flag.note || 'Flagged for review'}>Flagged{flag.note ? `: ${flag.note.length > 40 ? `${flag.note.slice(0, 39)}…` : flag.note}` : ''}</span>}
    </>
  );
}

function RowActions({ id, email, suspended, flagged, a, canFlag = true, canDelete = true }: { id: string; email: string; suspended: boolean; flagged: boolean; a: Actions; canFlag?: boolean; canDelete?: boolean }) {
  const busy = a.busyId === id;
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={() => a.onSuspend({ id, email, suspended })} className={`${btn} ${suspended ? 'bg-green-900/30 text-green-300 hover:bg-green-900/50' : 'bg-red-900/30 text-red-300 hover:bg-red-900/50'}`}>{busy ? 'Working…' : suspended ? 'Reactivate' : 'Suspend'}</button>
      {canFlag && <button type="button" disabled={busy} onClick={() => a.onFlag(id, email, flagged)} className={`${btn} bg-amber-900/30 text-amber-300 hover:bg-amber-900/50`}>{flagged ? 'Unflag' : 'Flag'}</button>}
      {canDelete && <button type="button" disabled={busy} onClick={() => a.onDelete({ id, email })} className={`${btn} bg-slate-700/60 text-slate-300 hover:bg-red-900/50 hover:text-red-200`}>Delete</button>}
    </div>
  );
}

const SOURCE_LABEL: Record<AdminAgentRow['source'], string> = { self_serve: 'Signed up themselves', brokerage: 'On a brokerage roster', granted: 'Workspace granted by admin' };

export function AdminAgentsTab({ rows, actions, onPlanChange }: { rows: AdminAgentRow[]; actions: Actions; onPlanChange: (id: string, plan: string) => void }) {
  const [profileOpen, setProfileOpen] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const trialing = rows.filter((r) => r.trial?.applies && !r.trial.expired).length;
  const paid = rows.filter((r) => r.plan === 'pro' || r.plan === 'team').length;
  const active30 = rows.filter((r) => r.last_active_at && now - new Date(r.last_active_at).getTime() < 30 * 86_400_000).length;
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="Agent accounts" value={rows.length} />
        <Stat label="On a trial now" value={trialing} tone="text-amber-300" />
        <Stat label="Agent Pro" value={paid} tone="text-green-400" />
        <Stat label="Active in 30 days" value={active30} tone="text-purple-300" />
      </div>
      <div className="bg-gradient-to-br from-slate-700 to-slate-800 border border-slate-600 rounded-lg overflow-x-auto">
        <table className="w-full">
          <thead><tr className="border-b border-slate-600 bg-slate-800/50"><th className={th}>Email</th><th className={th}>How they joined</th><th className={th}>Plan</th><th className={th}>Subscription / trial</th><th className={th}>Joined</th><th className={th}>Last active</th><th className={th}>Open</th><th className={th}>Closed</th><th className={th}>AI reads</th><th className={th}>Actions</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={10} className="px-4 py-8 text-center text-sm text-slate-500">No agent accounts yet.</td></tr>}
            {rows.map((r) => (
              <Fragment key={r.id}>
                <tr className="border-b border-slate-600 hover:bg-slate-700/50 transition">
                  <td className={td}>
                    <button type="button" onClick={() => setProfileOpen(profileOpen === r.id ? null : r.id)} className="text-left text-blue-300 hover:text-blue-200 hover:underline" title="Show everything about this account">{r.email}</button>
                    <div><Flags suspended={r.suspended} flag={r.flag} /></div>
                  </td>
                  <td className={td}>{SOURCE_LABEL[r.source]}{r.member_of && <span className="block text-xs text-slate-500">{r.member_of}</span>}</td>
                  <td className={td}>
                    {r.isAccount ? (
                      <select value={r.plan} onChange={(e) => onPlanChange(r.id, e.target.value)} disabled={actions.busyId === r.id} aria-label={`Plan for ${r.email}`} className="bg-slate-700 border border-slate-600 rounded-md px-2 py-1 text-sm text-slate-100 disabled:opacity-50">
                        <option value="starter">Agent {getPlan('starter').name}</option>
                        <option value="pro">Agent {getPlan('pro').name}</option>
                      </select>
                    ) : r.source === 'brokerage' ? <span>Provided by the brokerage</span> : <span>Agent workspace</span>}
                  </td>
                  <td className={td}>
                    {r.subscription_status ? <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${SUB_BADGE[r.subscription_status] || 'bg-slate-700 text-slate-300'}`}>{r.subscription_status.replace(/_/g, ' ')}</span> : null}
                    {r.trial?.applies ? <span className={`block text-xs ${r.trial.expired ? 'text-red-400' : 'text-slate-400'}`}>Trial {r.trial.expired ? 'ended' : 'ends'} {date(r.trial.trialEndsAt)}</span> : r.workspace_trial_ends_at ? <span className="block text-xs text-slate-400">Trial ends {date(r.workspace_trial_ends_at)}</span> : !r.subscription_status ? <span className="text-slate-500">—</span> : null}
                  </td>
                  <td className={td}>{date(r.created_at)}</td>
                  <td className={td}>{date(r.last_active_at)}{r.last_active_what && <span className="block text-xs text-slate-500">{r.last_active_what}</span>}</td>
                  <td className={td}>{r.open_deals}</td>
                  <td className={td}>{r.closed_deals}</td>
                  <td className={td}>{r.ai_reads ?? 0}</td>
                  <td className={td}><RowActions id={r.id} email={r.email} suspended={r.suspended} flagged={!!r.flag} a={actions} canFlag={r.isAccount} /></td>
                </tr>
                {profileOpen === r.id && <tr className="bg-slate-900/40 border-b border-slate-600"><td colSpan={10} className="px-6 py-5"><AdminUserProfile userId={r.id} /></td></tr>}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function AdminBrokeragesTab({ rows, actions, onTierChange }: { rows: AdminBrokerageRow[]; actions: Actions; onTierChange: (id: string, tier: 'basic' | 'pro') => void }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [profileOpen, setProfileOpen] = useState<string | null>(null);
  const seats = rows.reduce((n, r) => n + r.seats_joined, 0);
  const pilots = rows.filter((r) => r.status === 'pilot').length;
  const paying = rows.filter((r) => r.status === 'converted').length;
  const mrr = rows.filter((r) => r.status === 'converted').reduce((n, r) => n + (r.tier === 'pro' ? 25 : 20) * Math.max(10, r.seats_joined), 0);
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <Stat label="Brokerages" value={rows.length} />
        <Stat label="In pilot" value={pilots} tone="text-amber-300" />
        <Stat label="Paying" value={paying} tone="text-green-400" />
        <Stat label="Agent seats joined" value={seats} tone="text-purple-300" />
        <Stat label="Monthly recurring (est.)" value={`$${mrr.toLocaleString()}`} tone="text-green-400" />
      </div>
      <div className="bg-gradient-to-br from-slate-700 to-slate-800 border border-slate-600 rounded-lg overflow-x-auto">
        <table className="w-full">
          <thead><tr className="border-b border-slate-600 bg-slate-800/50"><th className={th}>Brokerage owner</th><th className={th}>Plan</th><th className={th}>Pilot / billing</th><th className={th}>Seats</th><th className={th}>Open deals</th><th className={th}>Closed</th><th className={th}>Joined</th><th className={th}>Last active</th><th className={th}>Actions</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={9} className="px-4 py-8 text-center text-sm text-slate-500">No brokerage accounts yet.</td></tr>}
            {rows.map((r) => (
              <Fragment key={r.id}>
                <tr className="border-b border-slate-600 hover:bg-slate-700/50 transition">
                  <td className={td}>
                    <div className="flex items-center gap-2">
                      <button type="button" aria-expanded={!!open[r.id]} aria-label={`${open[r.id] ? 'Hide' : 'Show'} roster for ${r.email}`} onClick={() => setOpen((p) => ({ ...p, [r.id]: !p[r.id] }))} className="shrink-0 w-5 h-5 flex items-center justify-center rounded text-slate-400 hover:text-slate-100 hover:bg-slate-600"><svg className={`w-3 h-3 transition-transform ${open[r.id] ? 'rotate-90' : ''}`} fill="currentColor" viewBox="0 0 20 20"><path d="M7 4l8 6-8 6V4z" /></svg></button>
                      <button type="button" onClick={() => setProfileOpen(profileOpen === r.id ? null : r.id)} className="text-left text-blue-300 hover:text-blue-200 hover:underline" title="Show everything about this account">{r.email}</button>
                    </div>
                    <div className="ml-7"><Flags suspended={r.suspended} flag={r.flag} /></div>
                  </td>
                  <td className={td}>
                    <select value={r.tier} onChange={(e) => onTierChange(r.id, e.target.value as 'basic' | 'pro')} disabled={actions.busyId === r.id} aria-label={`Brokerage plan for ${r.email}`} className="bg-slate-700 border border-slate-600 rounded-md px-2 py-1 text-sm text-slate-100 disabled:opacity-50">
                      <option value="basic">Brokerage ($20/agent)</option>
                      <option value="pro">Brokerage Pro ($25/agent)</option>
                    </select>
                  </td>
                  <td className={td}>
                    <span className="capitalize">{(r.status || '—').replace(/_/g, ' ')}</span>
                    {r.status === 'pilot' && <span className="block text-xs text-slate-500">ends {date(r.pilot_ends_on)}</span>}
                    {r.status === 'converted' && <span className="block text-xs text-slate-500">since {date(r.converted_on)}</span>}
                    {r.subscription_status && <span className={`mt-1 inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${SUB_BADGE[r.subscription_status] || 'bg-slate-700 text-slate-300'}`}>{r.subscription_status.replace(/_/g, ' ')}</span>}
                  </td>
                  <td className={td}>{r.seats_joined} joined{r.seats_invited > 0 && <span className="block text-xs text-slate-500">{r.seats_invited} invited</span>}{r.extra_seats > 0 && <span className="block text-xs text-slate-500">{r.extra_seats} extra bought</span>}</td>
                  <td className={td}>{r.open_deals}</td>
                  <td className={td}>{r.closed_deals}</td>
                  <td className={td}>{date(r.created_at)}</td>
                  <td className={td}>{date(r.last_active_at)}</td>
                  <td className={td}><RowActions id={r.id} email={r.email} suspended={r.suspended} flagged={!!r.flag} a={actions} /></td>
                </tr>
                {open[r.id] && (
                  <tr className="border-b border-slate-600 bg-slate-800/60"><td colSpan={9} className="px-6 py-4"><div className="ml-7">
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Roster ({r.roster.length})</p>
                    {r.roster.length === 0 ? <p className="text-sm text-slate-500">No agents invited yet.</p> : (
                      <div className="space-y-1.5">
                        {r.roster.map((a, i) => (
                          <div key={a.id ?? `${a.email}-${i}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 bg-slate-700/40 border border-slate-600 rounded-lg text-sm">
                            <span className="text-slate-100">{a.email}{a.status === 'pending' && <span className="ml-2 px-2 py-0.5 rounded-full text-xs bg-amber-900/30 text-amber-300">Invited</span>}</span>
                            <span className="text-xs text-slate-400">{a.open_deals} open · {a.closed_deals} closed · last sign-in {date(a.last_sign_in_at)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div></td></tr>
                )}
                {profileOpen === r.id && <tr className="bg-slate-900/40 border-b border-slate-600"><td colSpan={9} className="px-6 py-5"><AdminUserProfile userId={r.id} /></td></tr>}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
