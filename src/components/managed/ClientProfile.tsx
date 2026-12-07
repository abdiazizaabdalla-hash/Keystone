'use client';
import { formatPhoneNumber } from '@/lib/formatPhone';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { authFetch } from '@/lib/authClient';
import { STATUS_LABEL, cardCls } from './shared';
import { Avatar } from './CoordinatorProfile';

interface P { id: string; name: string; photoUrl?: string | null; email: string; phone: string; brokerage: string; kind: string; since: string; filesTogether: number; closedTogether: number; files: { id: string; number: string; kind: string; label: string; dealType: string; status: string; transactionId: string | null; listingId: string | null }[] }

export default function ClientProfile({ id }: { id: string }) {
  const [p, setP] = useState<P | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    authFetch(`/api/managed/clients/${id}`).then(async (r) => { const d = await r.json().catch(() => ({})); if (!live) return; if (r.ok) setP(d); else setErr(d.error || 'Could not load this profile.'); }).catch(() => live && setErr('Could not load this profile.'));
    return () => { live = false; };
  }, [id]);
  if (err) return <p className="p-6 text-sm text-slate-400">{err}</p>;
  if (!p) return <p className="p-6 text-sm text-slate-400">Loading…</p>;
  const since = new Date(p.since).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/dashboard/agents" className="text-sm text-[#2563eb] font-semibold">← Back to agents</Link>
      <section className={cardCls}>
        <div className="flex items-center gap-4">
          <Avatar name={p.name} photoUrl={p.photoUrl} size={72} />
          <div className="min-w-0"><h1 className="text-2xl font-bold text-slate-100">{p.name}</h1><p className="text-sm text-slate-300">{p.kind}{p.brokerage ? ` · ${p.brokerage}` : ''}</p></div>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
          {[['Files with you', String(p.filesTogether)], ['Closed together', String(p.closedTogether)], ['Working together since', since], ['Contact', p.email]].map(([k, v]) => <div key={k} className="rounded-xl border border-white/10 p-3 min-w-0"><dt className="text-xs text-slate-400">{k}</dt><dd className="text-sm font-semibold text-slate-100 mt-0.5 truncate">{v}</dd></div>)}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          {p.email && <a className="font-semibold text-[#2563eb]" href={`mailto:${p.email}`}>Email {p.name.split(' ')[0]}</a>}
          {p.phone && <a className="font-semibold text-[#2563eb]" href={`tel:${p.phone}`}>{formatPhoneNumber(p.phone)}</a>}
        </div>
        <h2 className="text-sm font-bold text-slate-100 mt-6 mb-2">Files together</h2>
        <ul className="space-y-2">{p.files.map((f) => { const href = f.listingId ? `/dashboard/listings/${f.listingId}` : f.transactionId ? `/dashboard/transactions/${f.transactionId}` : null; const row = <div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-sm font-semibold text-slate-100 truncate">{f.label}</p><p className="text-xs text-slate-400">{f.number} · {f.kind === 'listing' ? 'Listing' : 'Transaction'} · {f.dealType}</p></div><span className="text-xs text-slate-400 whitespace-nowrap">{STATUS_LABEL[f.status] ?? f.status}</span></div>; return <li key={f.id}>{href ? <Link href={href} className="block rounded-lg border border-white/10 px-3 py-2 hover:shadow-md transition">{row}</Link> : <div className="rounded-lg border border-white/10 px-3 py-2">{row}</div>}</li>; })}</ul>
      </section>
    </div>
  );
}
