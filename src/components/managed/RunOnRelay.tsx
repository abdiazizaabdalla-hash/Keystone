'use client';
import { useEffect, useState } from 'react';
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
        <p className="text-sm text-slate-300 mt-2 max-w-2xl">RelayManaged is where you receive files. Relay (relaytc.com) is the software to run your own business. The two accounts are linked by your email, and each site has its own sign-in. Files you accept here appear in your Relay account too, so you can work them with Relay&apos;s full toolset.</p>
      </header>
      {paid ? (
        <section className={`${cardCls} border-emerald-500/40`}><p className="font-semibold text-emerald-700">✓ Your Relay account ({plan}) is linked.</p><p className="text-sm text-slate-300 mt-1">Your managed files also appear in Relay, with automation, templates and everything else on your plan. Start your own deals there. Here, RelayManaged stays for managed files.</p><a href={RELAY_URL} target="_blank" rel="noopener noreferrer" className="inline-block mt-3 px-4 py-2 rounded-lg bg-[#2563eb] text-white text-sm font-semibold">Open Relay</a></section>
      ) : (
        <section className={`${cardCls} border-2 border-[#2563eb]`}>
          <p className="font-semibold text-slate-100">Starting your own deals is part of a Relay subscription.</p>
          <p className="text-sm text-slate-300 mt-1">Managed files cost you nothing to receive. To run your own clients and deals alongside them, subscribe on relaytc.com with this email. Your managed files then show up there as well.</p>
          <a href={RELAY_URL} target="_blank" rel="noopener noreferrer" className="inline-block mt-3 px-5 py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold">See plans on relaytc.com</a>
        </section>
      )}
      <section className={cardCls}>
        <h2 className="text-sm font-bold text-slate-100 mb-3">What Relay adds</h2>
        <ul className="grid sm:grid-cols-2 gap-3">{PERKS.map(([t, b]) => <li key={t} className="rounded-xl border border-white/10 p-3"><p className="text-sm font-semibold text-slate-100">{t}</p><p className="text-xs text-slate-400 mt-0.5">{b}</p></li>)}</ul>
      </section>
      <section className={cardCls}>
        <h2 className="text-sm font-bold text-slate-100 mb-2">How linking works</h2>
        <ol className="text-sm text-slate-300 space-y-1.5 list-decimal list-inside"><li>Subscribe on relaytc.com using the same email you use on RelayManaged.</li><li>Sign in to each site on its own. They are separate sites with separate sessions.</li><li>Managed files you accept appear in both. Managed stays managed: pay, closing and payout happen on RelayManaged.</li></ol>
      </section>
    </div>
  );
}
