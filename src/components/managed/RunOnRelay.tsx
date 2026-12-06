'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { authFetch } from '@/lib/authClient';
import { hasRelaySubscription } from '@/lib/managed/roleRules';
import { cardCls } from './shared';

const RELAY_URL = 'https://relaytc.com';
const PERKS: [string, string][] = [
  ['Your own deals and listings', 'Start, import and run every file for your own clients, not just managed ones.'],
  ['Checklists, dates and templates', 'Reusable checklists and deadlines that fill in from the contract.'],
  ['E-sign, documents and messages', 'Everything your clients and agents need in one place.'],
  ['Automation', 'Reminders and updates that go out without you chasing them.'],
  ['Invoices and your agent portal', 'Bill your own clients and give agents their own window into your work.'],
];

export default function RunOnRelay() {
  const [plan, setPlan] = useState<string | null | undefined>(undefined);
  useEffect(() => { authFetch('/api/managed/me').then((r) => r.json()).then((d) => setPlan(d.relayPlan ?? null)).catch(() => setPlan(null)); }, []);
  const paid = plan !== undefined && hasRelaySubscription(plan);
  return (
    <div className="max-w-3xl space-y-5">
      <header>
        <p className="text-xs font-semibold tracking-wide uppercase text-[#2563eb]">Relay for coordinators</p>
        <h1 className="text-3xl font-bold text-slate-100 mt-1">Run your whole business on Relay</h1>
        <p className="text-sm text-slate-300 mt-2 max-w-2xl">RelayManaged sends you files to coordinate. Relay is the software to run everything else: your own clients, your own deals, your own team. They use the same login, so your managed files and your own work end up in one account.</p>
      </header>
      {paid ? (
        <section className={`${cardCls} border-emerald-500/40`}><p className="font-semibold text-emerald-700">✓ You are on Relay ({plan}).</p><p className="text-sm text-slate-300 mt-1">You can start and import your own deals and listings from Transactions and Listings.</p><div className="flex gap-3 mt-3"><Link href="/dashboard/transactions/new" className="px-4 py-2 rounded-lg bg-[#2563eb] text-white text-sm font-semibold">Start a deal</Link><Link href="/dashboard/transactions" className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold">Open Transactions</Link></div></section>
      ) : (
        <section className={`${cardCls} border-2 border-[#2563eb]`}>
          <p className="font-semibold text-slate-100">Starting your own deals is part of a Relay subscription.</p>
          <p className="text-sm text-slate-300 mt-1">Managed files appear here at no cost to you. To add your own business alongside them, subscribe on relaytc.com with this same login.</p>
          <a href={RELAY_URL} target="_blank" rel="noopener noreferrer" className="inline-block mt-3 px-5 py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold">See plans on relaytc.com</a>
        </section>
      )}
      <section className={cardCls}>
        <h2 className="text-sm font-bold text-slate-100 mb-3">What Relay adds</h2>
        <ul className="grid sm:grid-cols-2 gap-3">{PERKS.map(([t, b]) => <li key={t} className="rounded-xl border border-white/10 p-3"><p className="text-sm font-semibold text-slate-100">{t}</p><p className="text-xs text-slate-400 mt-0.5">{b}</p></li>)}</ul>
      </section>
      <section className={cardCls}>
        <h2 className="text-sm font-bold text-slate-100 mb-2">How linking works</h2>
        <ol className="text-sm text-slate-300 space-y-1.5 list-decimal list-inside"><li>Sign in at relaytc.com with the same email and password you use here.</li><li>Choose a plan. Your account upgrades right away.</li><li>Come back here. Transactions and Listings now let you start and import your own deals, next to your managed files.</li></ol>
      </section>
    </div>
  );
}
