'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { authFetch } from '@/lib/authClient';
import { experienceLabel, initials } from '@/lib/managed/coordinatorProfile';
import { cardCls } from './shared';

interface Profile { id: string; name: string; photoUrl: string | null; years: number; states: string[]; dealTypes: string[]; bio: string; business: string; website: string; since: string | null; filesClosed: number }

export function Avatar({ name, photoUrl, size = 48 }: { name: string; photoUrl?: string | null; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (photoUrl) return <img src={photoUrl} alt={name} width={size} height={size} className="rounded-full object-cover shrink-0" style={{ width: size, height: size }} />;
  return <span aria-hidden className="rounded-full bg-[#2563eb] text-white font-bold grid place-items-center shrink-0" style={{ width: size, height: size, fontSize: size / 2.6 }}>{initials(name)}</span>;
}

export default function CoordinatorProfile({ id }: { id: string }) {
  const [p, setP] = useState<Profile | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    authFetch(`/api/managed/coordinators/${id}`).then(async (r) => { const d = await r.json().catch(() => ({})); if (!live) return; if (r.ok) setP(d); else setErr(d.error || 'Could not load this profile.'); }).catch(() => live && setErr('Could not load this profile.'));
    return () => { live = false; };
  }, [id]);
  if (err) return <p className="p-6 text-sm text-slate-400">{err}</p>;
  if (!p) return <p className="p-6 text-sm text-slate-400">Loading…</p>;
  const since = p.since ? new Date(p.since).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : null;
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/dashboard/managed" className="text-sm text-[#2563eb] font-semibold">← Back to your files</Link>
      <section className={cardCls}>
        <div className="flex items-center gap-4">
          <Avatar name={p.name} photoUrl={p.photoUrl} size={88} />
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-slate-100">{p.name}</h1>
            <p className="text-sm text-slate-300">{p.business ? `${p.business} · ` : ''}Vetted RelayManaged coordinator</p>
            <p className="text-sm text-emerald-600 font-semibold mt-1">✓ Approved by RelayManaged</p>
          </div>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
          {[['Experience', experienceLabel(p.years)], ['Files closed here', String(p.filesClosed)], ['Works in', p.states.length ? p.states.join(', ') : 'Any state'], ['With RelayManaged since', since ?? 'Recently']].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-white/10 p-3"><dt className="text-xs text-slate-400">{k}</dt><dd className="text-sm font-semibold text-slate-100 mt-0.5">{v}</dd></div>
          ))}
        </dl>
        {p.bio && <div className="mt-5"><h2 className="text-sm font-bold text-slate-100 mb-1">About</h2><p className="text-sm text-slate-300 whitespace-pre-line">{p.bio}</p></div>}
        <div className="mt-5"><h2 className="text-sm font-bold text-slate-100 mb-1">Handles</h2><p className="text-sm text-slate-300">{p.dealTypes.length ? p.dealTypes.join(', ') : 'Every deal type'}</p></div>
        {p.website && /^https?:\/\//.test(p.website) && <p className="mt-4 text-sm"><a className="text-[#2563eb] font-semibold" href={p.website} target="_blank" rel="noopener noreferrer">Website</a></p>}
      </section>
    </div>
  );
}
