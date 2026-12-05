'use client';
import { useState } from 'react';

// Illustrative portal preview. All names, addresses, dates and numbers are sample data.
const PILL: Record<string, string> = {
  'In progress': 'bg-cyan-500/15 text-cyan-300',
  'Needs attention': 'bg-amber-500/15 text-amber-300',
  'Closing soon': 'bg-emerald-500/15 text-emerald-300',
  Submitted: 'bg-slate-700 text-slate-300',
  'On track': 'bg-emerald-500/15 text-emerald-300',
};
const Pill = ({ s }: { s: string }) => <span className={`text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap ${PILL[s] ?? PILL.Submitted}`}>{s}</span>;

function Overview() {
  const rows = [
    ['412 Maple Ave', 'J. Rivera', 'T. Okafor', 'Jan 16', 'In progress'],
    ['88 Harbor Ln', 'S. Patel', 'Self-managed', 'Jan 22', 'In progress'],
    ['2210 Oak Ridge Dr', 'M. Chen', 'D. Alvarez', 'Jan 09', 'Needs attention'],
    ['15 Willow Ct', 'A. Brooks', 'T. Okafor', 'Dec 14', 'Closing soon'],
    ['901 Cedar St', 'L. Nguyen', 'Awaiting match', 'Feb 02', 'Submitted'],
  ];
  const stats = [['Agents', '38'], ['Open files', '142'], ['Need attention', '18'], ['Docs to review', '13'], ['Closing in 7 days', '9']];
  return (
    <div className="p-4 sm:p-6">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
        {stats.map(([l, v]) => (
          <div key={l} className="rounded-xl border border-slate-700 bg-slate-900/70 p-3"><p className="text-[11px] text-slate-500">{l}</p><p className={`text-2xl font-display font-semibold ${l === 'Need attention' ? 'text-amber-300' : 'text-slate-100'}`}>{v}</p></div>
        ))}
      </div>
      <div className="rounded-xl border border-slate-700 overflow-x-auto">
        <table className="w-full text-xs min-w-[560px]">
          <thead className="text-slate-500 text-left bg-slate-900/60"><tr>{['Property', 'Agent', 'Coordinator', 'Closing', 'Status'].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-700">
            {rows.map((r) => (<tr key={r[0]} className="text-slate-300"><td className="p-3 text-slate-100 font-medium">{r[0]}</td><td className="p-3">{r[1]}</td><td className="p-3">{r[2]}</td><td className="p-3">{r[3]}</td><td className="p-3"><Pill s={r[4]} /></td></tr>))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Transaction() {
  const steps: [string, string, boolean][] = [['Contract executed', 'Dec 02', true], ['Earnest money received', 'Dec 04', true], ['Inspection', 'Dec 09', true], ['Appraisal', 'Dec 18', false], ['Clear to close', 'Jan 08', false], ['Closing', 'Jan 16', false]];
  const docs: [string, boolean][] = [['Executed contract', true], ['Earnest money receipt', true], ['Inspection report', true], ['Lender approval', false], ['Title commitment', false]];
  const activity = [['Inspection report uploaded', 'T. Okafor', '2 hours ago'], ['Earnest money confirmed', 'T. Okafor', 'Yesterday'], ['File matched to coordinator', 'RelayManaged', 'Dec 02']];
  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div><p className="text-[11px] text-slate-500">Buyer-side · Resale · Agent J. Rivera</p><h3 className="font-display text-2xl font-semibold text-slate-100">412 Maple Ave, Austin TX</h3></div>
        <div className="flex items-center gap-3"><Pill s="On track" /><div className="text-right"><p className="font-display text-2xl font-semibold text-slate-100 leading-none">21 days</p><p className="text-[11px] text-slate-500">to closing</p></div></div>
      </div>
      <div className="grid lg:grid-cols-[1.2fr_1fr] gap-4">
        <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-5">
          <p className="text-xs font-medium text-slate-300 mb-4">Progress</p>
          <ol className="relative space-y-4 ml-1.5">
            <span className="absolute left-[5px] top-1.5 bottom-1.5 w-px bg-slate-600" aria-hidden="true" />
            {steps.map(([t, d, done]) => (
              <li key={t} className="relative pl-7 flex items-center justify-between gap-3">
                <span className={`absolute left-0 w-[11px] h-[11px] rounded-full border-2 ${done ? 'bg-blue-500 border-blue-500' : 'bg-white border-slate-600'}`} />
                <span className={`text-sm ${done ? 'text-slate-100' : 'text-slate-400'}`}>{t}</span><span className="text-xs text-slate-500">{d}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4 flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-blue-500/15 text-blue-300 text-sm font-semibold flex items-center justify-center">TO</span>
            <div className="flex-1"><p className="text-[11px] text-slate-500">Your coordinator</p><p className="text-sm text-slate-100 font-medium">T. Okafor</p></div>
            <span className="text-xs px-3 py-1.5 rounded-lg border border-slate-600 text-slate-300">Message</span>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4">
            <p className="text-xs font-medium text-slate-300 mb-3">Documents · 3 of 5</p>
            <ul className="space-y-2">{docs.map(([n, ok]) => (<li key={n} className="flex items-center gap-2 text-xs"><span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] ${ok ? 'bg-emerald-500/20 text-emerald-300' : 'border border-slate-600 text-transparent'}`}>✓</span><span className={ok ? 'text-slate-300' : 'text-slate-100 font-medium'}>{n}</span>{!ok && <span className="ml-auto text-amber-300">Awaiting</span>}</li>))}</ul>
          </div>
        </div>
      </div>
      <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4 mt-4">
        <p className="text-xs font-medium text-slate-300 mb-3">Recent activity</p>
        <ul className="divide-y divide-slate-700">{activity.map(([a, w, t]) => (<li key={a} className="py-2 flex items-center justify-between gap-3 text-xs"><span className="text-slate-100">{a} <span className="text-slate-500">· {w}</span></span><span className="text-slate-500 whitespace-nowrap">{t}</span></li>))}</ul>
      </div>
    </div>
  );
}

export default function PortalPreview() {
  const [tab, setTab] = useState<'overview' | 'transaction'>('overview');
  const tabs = [['overview', 'Brokerage overview'], ['transaction', 'Transaction progress']] as const;
  return (
    <div className="rounded-2xl border border-slate-700 bg-white overflow-hidden shadow-[0_30px_80px_-30px_rgba(15,27,61,0.22)]">
      <div className="flex flex-wrap items-center gap-3 px-4 sm:px-6 py-3 border-b border-slate-700 bg-slate-900/60">
        <div role="tablist" aria-label="Portal views" className="flex gap-1 p-1 rounded-lg bg-slate-800">
          {tabs.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)} className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === k ? 'bg-white text-slate-100 shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}>{l}</button>
          ))}
        </div>
        <span className="ml-auto text-[10px] uppercase tracking-wider text-slate-500 border border-slate-700 rounded px-1.5 py-0.5">Illustrative data</span>
      </div>
      {tab === 'overview' ? <Overview /> : <Transaction />}
    </div>
  );
}
