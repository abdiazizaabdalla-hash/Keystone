'use client';
import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { cardCls, money, post } from './shared';
import type { PaymentOption as Opt } from '@/lib/managed/upfront';

interface Sum { option: Opt; feeCents: number; percent: number; dueNowCents: number; atClosingCents: number }

// How an agent or brokerage pays for the files they hand off. Applies to files handed off from now on.
export default function PaymentOption() {
  const [cur, setCur] = useState<Sum | null>(null);
  const [other, setOther] = useState<Sum | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { authFetch('/api/managed/payment-option').then((r) => r.json()).then((d) => { if (!d.error) { setCur(d); setOther(d.other); } }).catch(() => {}); }, []);
  if (!cur || !other) return null;
  const opts = [cur, other].sort((a) => (a.option === 'split' ? -1 : 1));
  const choose = async (o: Opt) => {
    if (o === cur.option) return;
    setBusy(true);
    const r = await post('/api/managed/payment-option', { option: o });
    if (r.ok) { const next = r.data as unknown as Sum; setCur(next); setOther(cur); }
    setBusy(false);
  };
  return (
    <section aria-label="How you pay" className={`${cardCls} space-y-3`}>
      <div><h2 className="text-base font-semibold text-slate-100">How you pay</h2><p className="text-xs text-slate-400">Applies to files you hand off from now on. {cur.percent > 0 ? '' : 'Nothing is charged up front while payments are being tested.'}</p></div>
      <div role="radiogroup" className="grid sm:grid-cols-2 gap-3">
        {opts.map((o) => (
          <button key={o.option} type="button" role="radio" aria-checked={cur.option === o.option} disabled={busy} onClick={() => choose(o.option)}
            className={`text-left rounded-xl border p-4 transition ${cur.option === o.option ? 'border-[#2563eb] bg-[#eef4ff]' : 'border-[#cbd5e1] bg-white hover:border-[#94a3b8]'}`}>
            <span className="block text-sm font-semibold text-slate-100">{o.option === 'split' ? 'Split payment' : 'Pay in full'}{o.option === 'split' && <span className="ml-2 text-[11px] font-bold text-[#2563eb]">Recommended</span>}</span>
            <span className="block text-2xl font-bold text-slate-100 mt-1">{money(o.dueNowCents)} <span className="text-xs font-medium text-slate-400">due when a coordinator accepts</span></span>
            <span className="block text-xs text-slate-400 mt-1">{o.atClosingCents > 0 ? `${money(o.atClosingCents)} due at closing` : 'No balance at closing'} · total {money(o.feeCents)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
