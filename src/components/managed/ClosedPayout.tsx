'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { authFetch } from '@/lib/authClient';
import { payoutPhase, payoutReleaseBy } from '@/lib/managed/closing';
import { btnCls, btnLine, cardCls, money } from './shared';

interface Detail { place?: string; client?: { name: string } | null; number: string; role: 'coordinator' | 'client'; status: string; closedAt: string | null; payoutStatus: string | null; amounts: { payoutCents?: number } }

// The coordinator's screen the moment a file closes: what they earned, when it is released, and what (if anything) they must do.
export default function ClosedPayout({ id }: { id: string }) {
  const [d, setD] = useState<Detail | null>(null);
  const [connected, setConnected] = useState(true);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    Promise.all([authFetch(`/api/managed/requests/${id}`), authFetch('/api/managed/payments')]).then(async ([a, b]) => {
      const det = await a.json().catch(() => ({})); const pay = await b.json().catch(() => ({}));
      if (!live) return;
      if (!a.ok) { setErr(det.error || 'Could not load this file.'); return; }
      setD(det); setConnected(Boolean(pay.stripe?.connected));
    }).catch(() => live && setErr('Could not load this file.'));
    return () => { live = false; };
  }, [id]);
  if (err) return <p className="p-6 text-sm text-slate-400">{err}</p>;
  if (!d) return <p className="p-6 text-sm text-slate-400">Loading…</p>;
  const phase = payoutPhase(d.payoutStatus, connected);
  const by = payoutReleaseBy(d.closedAt);
  const byText = by ? new Date(`${by}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'the next payout run';
  const steps: [string, boolean][] = [['Both sides confirmed the work is complete', true], ['File complete', d.status === 'closed'], [phase === 'sent' ? 'Payout sent' : `Paid in the payout run on ${byText}`, phase === 'sent']];
  const when = d.closedAt ? new Date(d.closedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '';
  const sent = phase === 'sent';
  const rows: [string, string][] = [['File', d.number], ...(d.place ? [['Property', d.place] as [string, string]] : []), ...(d.client?.name ? [['Agent', d.client.name] as [string, string]] : []), ...(when ? [['Completed', when] as [string, string]] : []), ['Payout status', sent ? 'Sent to your Stripe account' : phase === 'connect' ? 'Waiting for Stripe setup' : `Releases by ${byText}`]];
  return (
    <div className="max-w-2xl space-y-4">
      <header>
        <p className="text-xs font-semibold tracking-wide uppercase text-slate-500">Payout statement</p>
        <h1 className="text-2xl font-bold text-slate-100">{d.number} is complete</h1>
      </header>
      <section className={`${cardCls} !p-0 overflow-hidden`}>
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#d5dde9] px-6 py-5">
          <div><p className="text-xs text-slate-500">Your payout</p><p className="text-4xl font-bold tracking-tight text-slate-100">{money(d.amounts.payoutCents)}</p></div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${sent ? 'bg-emerald-100 text-emerald-800' : 'bg-[#eef2f8] text-[#334155]'}`}>{sent ? 'Paid' : 'Scheduled'}</span>
        </div>
        <dl className="px-6 py-4 grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
          {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd className="text-slate-100">{v}</dd></div>)}
        </dl>
        <ol className="border-t border-[#d5dde9] px-6 py-4 text-sm space-y-2">
          {steps.map(([t, done]) => <li key={t} className="flex items-center gap-3"><span aria-hidden className={`h-2 w-2 rounded-full ${done ? 'bg-emerald-600' : 'bg-[#cbd5e1]'}`} /><span className={done ? 'text-slate-100' : 'text-slate-500'}>{t}</span></li>)}
        </ol>
        {phase === 'connect' && <div className="border-t border-[#d5dde9] bg-amber-50 px-6 py-4"><p className="text-sm font-semibold text-amber-900">Connect Stripe to receive this payout.</p><p className="text-xs text-amber-800 mt-1">The payout is held for you and is released once your account is connected.</p><Link href="/dashboard/managed/payments" className={`${btnCls} mt-3 inline-block`}>Connect Stripe</Link></div>}
      </section>
      <div className="flex gap-3"><Link href="/dashboard/managed" className={btnCls}>Back to my files</Link><Link href="/dashboard/managed/payments" className={btnLine}>Payments</Link></div>
    </div>
  );
}
