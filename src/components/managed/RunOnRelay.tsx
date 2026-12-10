'use client';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { hasRelaySubscription } from '@/lib/managed/roleRules';
import { cardCls, post } from './shared';

const RELAY_URL = 'https://www.relaytc.com/for-tcs';
const PERKS: [string, string][] = [
  ['Your own deals and listings', 'Start, import and run every file for your own clients, not just managed ones.'],
  ['Checklists, dates and templates', 'Reusable checklists and deadlines that fill in from the contract.'],
  ['E-sign, documents and messages', 'Everything your clients and agents need in one place.'],
  ['Automation', 'Reminders and updates that go out without you chasing them.'],
  ['Invoices and your agent portal', 'Bill your own clients and give agents their own window into your work.'],
];

export default function RunOnRelay() {
  const [plan, setPlan] = useState<string | null | undefined>(undefined);
  const [link, setLink] = useState<{ email: string; plan: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(() => { authFetch('/api/managed/me').then((r) => r.json()).then((d) => { setPlan(d.relayPlan ?? null); setLink(d.relayLink ?? null); }).catch(() => setPlan(null)); }, []);
  useEffect(() => {
    load();
    // Coming back from relaytc.com after linking: pick the new link up without a manual reload.
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);
  const startLink = async () => {
    setBusy(true); setMsg(null);
    const r = await post('/api/managed/relay-link/start', {});
    setBusy(false);
    if (r.ok && typeof r.data.url === 'string') window.open(r.data.url, '_blank', 'noopener');
    else setMsg({ ok: false, text: String(r.data.error || 'Could not start linking. Please try again.') });
  };
  const refresh = async () => {
    setBusy(true); setMsg(null);
    const r = await post('/api/managed/relay-link/refresh', {});
    setBusy(false);
    if (r.ok) { setMsg({ ok: true, text: r.data.sent ? `Status updated. ${r.data.sent} managed file${r.data.sent === 1 ? '' : 's'} sent to Relay.` : 'Status updated.' }); load(); } else setMsg({ ok: false, text: String(r.data.error || 'Could not check just now.') });
  };
  const syncNow = async () => {
    setBusy(true); setMsg(null);
    const r = await post('/api/managed/relay-link/sync', {});
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: r.data.sent ? `${r.data.sent} managed file${r.data.sent === 1 ? '' : 's'} sent to your Relay account.` : 'Nothing new to send.' } : { ok: false, text: String(r.data.error || 'Could not send just now.') });
  };
  const paid = plan !== undefined && hasRelaySubscription(plan);
  return (
    <div className="max-w-3xl space-y-5">
      <header>
        <p className="text-xs font-semibold tracking-wide uppercase text-[#2563eb]">Relay for coordinators</p>
        <h1 className="text-3xl font-bold text-slate-100 mt-1">Run your whole business on Relay</h1>
        <p className="text-sm text-slate-300 mt-2 max-w-2xl">RelayManaged is where you receive files. Relay (relaytc.com) is the software to run your own business. They are separate sites with separate sign-ins. Link them once and RelayManaged knows which Relay account is yours. The emails do not have to match.</p>
      </header>
      {link ? (
        <section className={`${cardCls} ${paid ? 'border-emerald-500/40' : 'border-2 border-[#2563eb]'}`}>
          <p className="font-semibold text-emerald-700">✓ Linked to Relay account {link.email}{plan ? ` (${plan})` : ''}.</p>
          {paid
            ? <p className="text-sm text-slate-300 mt-1">Your plan includes starting your own deals, automation and templates on relaytc.com. Your managed transactions are copied into your Relay workspace and kept up to date; pay, closing and payouts stay here on RelayManaged.</p>
            : <p className="text-sm text-slate-300 mt-1">Starting your own deals is part of a Relay subscription. Managed files cost you nothing to receive. Subscribe on relaytc.com to run your own clients alongside them.</p>}
          <div className="flex flex-wrap items-center gap-3 mt-3">
            {!paid && <a href={RELAY_URL} target="_blank" rel="noopener noreferrer" className="px-5 py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold">See plans on relaytc.com</a>}
            {(paid || plan === 'trial') && <button type="button" disabled={busy} onClick={syncNow} className="px-5 py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold disabled:opacity-50">Send my managed files to Relay</button>}
            <button type="button" disabled={busy} onClick={refresh} className="px-4 py-2 rounded-lg border border-[#94a3b8] text-sm font-semibold text-slate-200 disabled:opacity-50">{busy ? 'Checking…' : 'Check my status'}</button>
            {msg && <span role="status" className={`text-sm ${msg.ok ? 'text-emerald-600' : 'text-red-600'}`}>{msg.text}</span>}
          </div>
        </section>
      ) : (
        <section className={`${cardCls} border-2 border-[#2563eb]`}>
          <p className="font-semibold text-slate-100">Link your Relay account</p>
          <p className="text-sm text-slate-300 mt-1">Already on Relay, or about to be? Link it here. Starting your own deals is part of a Relay subscription; managed files cost you nothing to receive.</p>
          <div className="flex flex-wrap items-center gap-3 mt-3">
            <button type="button" disabled={busy} onClick={startLink} className="px-5 py-2.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-50 text-white text-sm font-semibold">{busy ? 'Opening…' : 'Link my Relay account'}</button>
            <a href={RELAY_URL} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-[#2563eb] underline">See plans on relaytc.com</a>
            {msg && <span role="status" className={`text-sm ${msg.ok ? 'text-emerald-600' : 'text-red-600'}`}>{msg.text}</span>}
          </div>
        </section>
      )}
      <section className={cardCls}>
        <h2 className="text-sm font-bold text-slate-100 mb-3">What Relay adds</h2>
        <ul className="grid sm:grid-cols-2 gap-3">{PERKS.map(([t, b]) => <li key={t} className="rounded-xl border border-white/10 p-3"><p className="text-sm font-semibold text-slate-100">{t}</p><p className="text-xs text-slate-400 mt-0.5">{b}</p></li>)}</ul>
      </section>
      <section className={cardCls}>
        <h2 className="text-sm font-bold text-slate-100 mb-2">How linking works</h2>
        <ol className="text-sm text-slate-300 space-y-1.5 list-decimal list-inside"><li>Choose Link my Relay account. It opens relaytc.com.</li><li>Sign in to Relay, or create an account, and confirm the link. Any Relay email works.</li><li>Come back here and your status updates. Subscribe on relaytc.com to run your own deals.</li><li>Managed stays managed: pay, closing and payout happen on RelayManaged.</li></ol>
      </section>
    </div>
  );
}
