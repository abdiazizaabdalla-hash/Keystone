'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { invoiceLabel, payoutLabel } from '@/lib/managed/payments';
import PaymentOption from './PaymentOption';
import { btnCls, btnLine, cardCls, money, post } from './shared';

interface PayRow { requestId: string; number: string; label: string; status: string; amountCents: number; settledAt: string | null; message?: string | null; paidAt?: string | null; url?: string | null }
interface Data {
  stripe: { connected: boolean; status: string | null; mode: 'test' | 'off' };
  coordinator: { rows: PayRow[]; summary: { paidCents: number; waitingCents: number; inProgressCents: number } } | null;
  client: { rows: PayRow[]; summary: { settledCents: number; paidCents: number; dueCents: number; upcomingCents: number } } | null;
}
const tone: Record<string, string> = { done: 'text-emerald-600 font-semibold', waiting: 'text-slate-500', action: 'text-blue-400 font-semibold', problem: 'text-red-300 font-semibold' };
const dateOf = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—');

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <div className={cardCls}><p className="text-xs text-slate-400">{label}</p><p className="text-2xl font-bold text-slate-100 mt-1">{value}</p>{sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}</div>;
}

export default function ManagedPayments() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await authFetch('/api/managed/payments');
    if (r.ok) setD(await r.json()); else setErr('Could not load payments. Please try again.');
  }, []);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);

  const connect = async () => {
    setBusy(true); setErr(null);
    const r = await post('/api/stripe/connect/start', { from: 'settings', next: '/dashboard/managed/payments' });
    setBusy(false);
    if (r.ok && typeof r.data.url === 'string') window.location.href = r.data.url; else setErr(String(r.data.error || 'Could not start Stripe setup.'));
  };
  const release = async () => {
    setBusy(true); setMsg(null); setErr(null);
    const r = await post('/api/managed/payments', { action: 'release' });
    setBusy(false);
    if (!r.ok) { setErr(String(r.data.error)); return; }
    setMsg(Number(r.data.released) > 0 ? `${r.data.released} payout${Number(r.data.released) === 1 ? '' : 's'} sent.` : 'Nothing to send right now.');
    await load();
  };

  if (!d && !err) return <div className="p-8 text-sm text-slate-400">Loading…</div>;
  const c = d?.coordinator, cl = d?.client;
  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-slate-100">Payments</h1>
        <p className="text-sm text-slate-400">{c && cl ? 'What you are paid and what you are billed on managed files.' : c ? 'What you are paid for the files you coordinate.' : 'What you are billed for the files you hand off.'}</p>
      </header>
      {err && <p role="alert" className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">{err}</p>}
      {msg && <p role="status" className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-200">{msg}</p>}
      {cl && <PaymentOption />}
      {d?.stripe.mode === 'off' && <p className={`${cardCls} text-sm text-slate-300`}>Payments are not live yet. Amounts below are what will be paid and billed once they open.</p>}

      {c && (
        <section aria-label="Coordinator payouts" className="space-y-4">
          <h2 className="text-lg font-bold text-slate-100">Your payouts</h2>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            <Kpi label="Paid to you" value={money(c.summary.paidCents)} sub="Sent to your Stripe account" />
            <Kpi label="Waiting for you" value={money(c.summary.waitingCents)} sub={c.summary.waitingCents ? 'Connect Stripe to receive it' : 'Nothing waiting'} />
            <Kpi label="Coming after closing" value={money(c.summary.inProgressCents)} sub="Released once both sides confirm" />
          </div>
          <div className={`${cardCls} flex flex-wrap items-center gap-3`}>
            <div className="flex-1 min-w-56">
              <p className="text-sm font-semibold text-slate-100">{d?.stripe.connected ? '✓ Stripe is connected' : d?.stripe.status === 'pending' ? 'Finish connecting Stripe' : 'Connect Stripe to get paid'}</p>
              <p className="text-xs text-slate-400">{d?.stripe.connected ? 'Payouts go straight to your bank through Stripe, every other week, for files confirmed Clear to Close by both sides.' : 'You are paid per file through Stripe after the closing is confirmed. Setup takes a few minutes.'}</p>
            </div>
            {!d?.stripe.connected && <button className={btnCls} disabled={busy} onClick={connect}>{d?.stripe.status === 'pending' ? 'Finish setup' : 'Connect Stripe'}</button>}
            {d?.stripe.connected && c.summary.waitingCents > 0 && <button className={btnCls} disabled={busy} onClick={release}>Send waiting payouts</button>}
          </div>
          <PayTable rows={c.rows} kind="payout" />
        </section>
      )}

      {cl && (
        <section aria-label="Billing" className="space-y-4">
          <h2 className="text-lg font-bold text-slate-100">Your billing</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi label="Billed" value={money(cl.summary.settledCents)} sub="Closed files" />
            <Kpi label="Paid" value={money(cl.summary.paidCents)} />
            <Kpi label="Due" value={money(cl.summary.dueCents)} sub={cl.summary.dueCents ? 'Pay from each invoice' : 'Nothing due'} />
            <Kpi label="Coming at closing" value={money(cl.summary.upcomingCents)} sub="Billed after both sides confirm" />
          </div>
          <PayTable rows={cl.rows} kind="invoice" />
        </section>
      )}

      {!c && !cl && !err && (
        <div className={cardCls}><p className="text-sm text-slate-300 max-w-2xl">No managed files yet, so there is nothing to pay or bill. Once a file is handed off or accepted, its fee or payout appears here.</p></div>
      )}
    </div>
  );
}

function PayTable({ rows, kind }: { rows: PayRow[]; kind: 'payout' | 'invoice' }) {
  return (
    <div className={`${cardCls} !p-0 overflow-x-auto`}>
      <table className="w-full text-sm min-w-[40rem]">
        <thead className="text-xs text-slate-500 text-left"><tr><th className="p-3">File</th><th className="p-3">{kind === 'payout' ? 'Payout' : 'Fee'}</th><th className="p-3">Status</th><th className="p-3">Date</th><th className="p-3" /></tr></thead>
        <tbody className="divide-y divide-white/10">
          {rows.map((r) => {
            const l = kind === 'payout' ? payoutLabel(r.status) : invoiceLabel(r.status, r.paidAt);
            const open = r.status === 'open';
            return (
              <tr key={r.requestId}>
                <td className="p-3"><p className="font-semibold text-slate-100">{r.label}</p><p className="text-xs text-slate-400">{r.number}</p></td>
                <td className="p-3 text-slate-100 font-semibold">{money(r.amountCents)}</td>
                <td className="p-3"><span className={tone[open ? 'waiting' : l.tone]}>{open ? 'After closing' : l.text}</span>{r.message && l.tone !== 'done' && <p className="text-xs text-slate-500 mt-0.5">{r.message}</p>}</td>
                <td className="p-3 text-slate-400">{dateOf(r.paidAt || r.settledAt)}</td>
                <td className="p-3 text-right">{kind === 'invoice' && r.status === 'settled' && <Link href={`/dashboard/managed/invoices/${r.requestId}`} className={btnLine}>{r.paidAt ? 'View invoice' : 'View and pay'}</Link>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
