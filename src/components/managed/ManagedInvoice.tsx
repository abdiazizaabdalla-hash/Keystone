'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { authFetch } from '@/lib/authClient';
import { btnCls, btnLine, cardCls, money, post } from './shared';

interface Inv { requestId: string; number: string; fileNumber: string; issuedAt: string; dueOn: string; state: 'paid' | 'overdue' | 'due'; paidAt: string | null; amountCents: number; depositCents?: number; totalCents?: number; billTo: { name: string; email: string }; description: string; onlinePayment: boolean; payUrl: string | null }
const day = (s: string) => new Date(s).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });

export default function ManagedInvoice({ id }: { id: string }) {
  const [inv, setInv] = useState<Inv | null>(null);
  const [err, setErr] = useState('');
  const [admin, setAdmin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [justClosed] = useState(() => { try { return new URLSearchParams(window.location.search).get('closed') === '1'; } catch { return false; } });
  const load = async () => {
    const r = await authFetch(`/api/managed/invoices/${id}`); const d = await r.json().catch(() => ({}));
    if (r.ok) setInv(d); else setErr(d.error || 'Could not load this invoice.');
  };
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    authFetch('/api/managed/me').then((r) => r.json()).then((d) => setAdmin(d.role === 'admin')).catch(() => {});
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (err) return <div className="max-w-2xl space-y-3"><Link href="/dashboard/managed/payments" className="text-sm text-[#2563eb] font-semibold">← Payments</Link><p className="text-sm text-slate-400">{err}</p></div>;
  if (!inv) return <p className="p-6 text-sm text-slate-400">Loading…</p>;
  const badge = inv.state === 'paid' ? ['Paid', 'bg-emerald-100 text-emerald-800'] : inv.state === 'overdue' ? ['Overdue', 'bg-red-100 text-red-800'] : ['Due ' + day(inv.dueOn), 'bg-blue-100 text-blue-800'];
  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/dashboard/managed/payments" className="text-sm text-[#2563eb] font-semibold">← Payments</Link>
        <button className={btnLine} onClick={() => window.print()}>Print or save as PDF</button>
      </div>
      {justClosed && !inv.paidAt && (
        <section className="mg-hero rounded-2xl bg-[#0f1b3d] text-white p-6 text-center">
          <p className="text-3xl" aria-hidden>🎉</p>
          <h2 className="text-2xl font-bold mt-1">File closed. Congratulations.</h2>
          <p className="text-sm text-blue-100 mt-1">Your invoice is below. Pay now to finish, or pay any time within 14 days.</p>
          <ol className="grid grid-cols-3 gap-2 mt-5 text-xs text-left max-w-md mx-auto">
            {[['Both sides confirmed', true], ['Invoice issued', true], ['Pay invoice', false]].map(([t, done]) => <li key={String(t)}><div className={`h-1.5 rounded-full ${done ? 'bg-emerald-400' : 'bg-blue-400'}`} /><span className="block mt-1">{done ? '✓ ' : '3. '}{t}</span></li>)}
          </ol>
        </section>
      )}
      <section className={cardCls}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="text-xs uppercase tracking-wide text-slate-400">Invoice</p><h1 className="text-2xl font-bold text-slate-100">{inv.number}</h1></div>
          <span className={`px-3 py-1 rounded-full text-sm font-semibold ${badge[1]}`}>{badge[0]}</span>
        </div>
        <dl className="grid sm:grid-cols-3 gap-4 mt-5 text-sm">
          <div><dt className="text-xs text-slate-400">Bill to</dt><dd className="font-semibold text-slate-100">{inv.billTo.name}</dd><dd className="text-slate-400">{inv.billTo.email}</dd></div>
          <div><dt className="text-xs text-slate-400">Issued</dt><dd className="font-semibold text-slate-100">{day(inv.issuedAt)}</dd></div>
          <div><dt className="text-xs text-slate-400">Due</dt><dd className="font-semibold text-slate-100">{day(inv.dueOn)} (net 14)</dd></div>
        </dl>
        <table className="w-full text-sm mt-6"><thead className="text-xs text-slate-500 text-left"><tr><th className="py-2">Description</th><th className="py-2 text-right">Amount</th></tr></thead>
          <tbody><tr className="border-t border-white/10"><td className="py-3 text-slate-100">{inv.description}<span className="block text-xs text-slate-400">File {inv.fileNumber}</span></td><td className="py-3 text-right font-semibold text-slate-100">{money((inv.depositCents ?? 0) > 0 ? inv.totalCents : inv.amountCents)}</td></tr>
            {(inv.depositCents ?? 0) > 0 && <tr className="border-t border-white/10"><td className="py-3 text-slate-300">Deposit already billed</td><td className="py-3 text-right text-slate-300">−{money(inv.depositCents ?? 0)}</td></tr>}
            <tr className="border-t border-white/10"><td className="py-3 font-bold text-slate-100">Total due</td><td className="py-3 text-right font-bold text-slate-100">{inv.paidAt ? money(0) : money(inv.amountCents)}</td></tr></tbody></table>
        <div className="mt-5 print:hidden">
          {inv.paidAt ? <p className="text-sm font-semibold text-emerald-600">✓ Paid on {day(inv.paidAt)}. Thank you.</p>
            : inv.payUrl ? <a href={inv.payUrl} target="_blank" rel="noopener noreferrer" className={btnCls}>Pay {money(inv.amountCents)}</a>
              : <div><button disabled className={`${btnCls} opacity-50 cursor-not-allowed`}>Pay online</button><p className="text-xs text-slate-400 mt-2 max-w-md">Online payment is not switched on yet. RelayManaged will email you when it is, and nothing is charged until you pay. Questions about this invoice: reply to any RelayManaged email.</p></div>}
          {admin && !inv.paidAt && <button className={`${btnLine} mt-3`} onClick={async () => { if (!window.confirm('Record this invoice as paid (a check or transfer received outside Stripe)?')) return; setBusy(true); await post(`/api/managed/invoices/${inv.requestId}`, { action: 'mark_paid' }); await load(); setBusy(false); }} disabled={busy}>Record payment received</button>}
        </div>
      </section>
    </div>
  );
}
