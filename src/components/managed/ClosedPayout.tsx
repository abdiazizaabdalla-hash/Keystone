'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { authFetch } from '@/lib/authClient';
import { payoutPhase, payoutReleaseBy } from '@/lib/managed/closing';
import { btnCls, btnLine, cardCls, money } from './shared';

interface Detail { number: string; role: 'coordinator' | 'client'; status: string; closedAt: string | null; payoutStatus: string | null; amounts: { payoutCents?: number } }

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
  const byText = by ? new Date(by).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'within 24 hours';
  const steps: [string, boolean][] = [['Both sides confirmed closing', true], ['File closed', d.status === 'closed'], [phase === 'sent' ? 'Payout sent' : `Payout released by ${byText}`, phase === 'sent']];
  return (
    <div className="max-w-2xl space-y-4">
      <section className="mg-hero rounded-2xl bg-[#0f1b3d] text-white p-6 text-center">
        <p className="text-3xl" aria-hidden>✅</p>
        <h1 className="text-2xl font-bold mt-1">{d.number} is closed. Well done.</h1>
        <p className="text-4xl font-bold mt-3">{money(d.amounts.payoutCents)}</p>
        <p className="text-sm text-blue-100 mt-1">{phase === 'sent' ? 'Sent to your Stripe account.' : 'Your payout is released within 24 hours of closing.'}</p>
      </section>
      <section className={cardCls}>
        <ol className="space-y-3">{steps.map(([t, done]) => <li key={t} className="flex items-center gap-3 text-sm"><span aria-hidden className={`w-6 h-6 rounded-full grid place-items-center text-xs font-bold ${done ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-500'}`}>{done ? '✓' : '·'}</span><span className={done ? 'text-slate-100 font-semibold' : 'text-slate-400'}>{t}</span></li>)}</ol>
        {phase === 'connect' && <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4"><p className="text-sm font-semibold text-amber-900">One thing left: connect Stripe to receive this payout.</p><p className="text-xs text-amber-800 mt-1">It takes a few minutes. Your payout waits safely until you do.</p><Link href="/dashboard/managed/payments" className={`${btnCls} mt-3 inline-block`}>Connect Stripe</Link></div>}
      </section>
      <div className="flex gap-3"><Link href="/dashboard/managed" className={btnCls}>Back to my files</Link><Link href="/dashboard/managed/payments" className={btnLine}>Payments</Link></div>
    </div>
  );
}
