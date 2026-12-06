'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { STAGES, stageIndex } from '@/lib/managed/journey';
import { STATUS_LABEL, money } from './shared';

interface F { id: string; number: string; kind: string; transactionId: string | null; listingId: string | null; address: string | null; city: string; state: string; status: string; role: string; clientEmail?: string | null; clientId?: string | null; hasCoordinator: boolean; setupApproved?: boolean; amountCents: number }

/** On a coordinator's Agents page (RelayManaged only): the managed files shared with this agent, and a way to invite an agent who is not on RelayManaged yet. */
export default function AgentManagedFiles({ name, email }: { name: string; email: string | null }) {
  const [files, setFiles] = useState<F[] | null>(null);
  useEffect(() => {
    let alive = true;
    authFetch('/api/managed/mine').then((r) => (r.ok ? r.json() : null)).then((d) => { if (alive) setFiles(d ? (d.files as F[]) : []); }).catch(() => { if (alive) setFiles([]); });
    return () => { alive = false; };
  }, []);
  if (files === null) return null;
  const mine = email ? files.filter((f) => f.role === 'coordinator' && f.clientEmail === email.trim().toLowerCase()) : [];
  const invite = email ? `mailto:${email}?subject=${encodeURIComponent('Hand your files to RelayManaged')}&body=${encodeURIComponent(`Hi ${name.split(' ')[0] || ''},\n\nI now take overflow and managed files through RelayManaged. You can hand a file off, keep your own workspace, and see every step. Sign in with your Relay login at https://relaymanaged.com.\n\nThanks`)}` : null;
  return (
    <div className="mt-4 rounded-xl border border-white/10 p-4">
      <div className="flex items-center justify-between gap-3"><p className="text-sm font-semibold text-slate-100">RelayManaged files with {name.split(' ')[0] || 'this agent'}</p>{mine[0]?.clientId && <Link href={`/dashboard/managed/clients/${mine[0].clientId}`} className="text-sm font-semibold text-[#2563eb]">View agent profile</Link>}</div>
      {mine.length === 0 ? (
        <p className="text-sm text-slate-400 mt-1">No managed files together yet.{invite && <> <a href={invite} className="font-semibold text-blue-400 hover:underline">Invite {name.split(' ')[0] || 'them'} to RelayManaged</a> so they can hand you files.</>}</p>
      ) : (
        <ul className="mt-2 space-y-2">{mine.map((f) => {
          const idx = stageIndex({ status: f.status, hasCoordinator: f.hasCoordinator, hasFile: Boolean(f.transactionId || f.listingId), setupApproved: Boolean(f.setupApproved) });
          const href = f.listingId ? `/dashboard/listings/${f.listingId}` : f.transactionId ? `/dashboard/transactions/${f.transactionId}` : null;
          const row = (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0"><p className="text-sm font-semibold text-slate-100 truncate">{f.address || `${f.city}, ${f.state}`}</p><p className="text-xs text-slate-400">{f.number} · {STAGES[idx]} · {STATUS_LABEL[f.status] ?? f.status}</p></div>
              <span className="text-xs font-semibold text-slate-200">Payout {money(f.amountCents)}</span>
            </div>
          );
          return <li key={f.id}>{href ? <Link href={href} className="block rounded-lg border border-white/10 px-3 py-2 hover:shadow-md transition">{row}</Link> : <div className="rounded-lg border border-white/10 px-3 py-2">{row}</div>}</li>;
        })}</ul>
      )}
    </div>
  );
}
