'use client';
import Link from 'next/link';
import { useState } from 'react';
import { changesSince, snapshot, toCelebrate, type ProgressFile, type Seen } from '@/lib/managed/progress';
import { cardCls } from './shared';

const SEEN = 'mg-seen-stages';
const ACK = 'mg-ack-closed';
const read = <T,>(k: string, fallback: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is a convenience only */ } };

// The first thing someone sees after signing in: closings to celebrate, then everything that moved forward since they last looked.
export default function WhatsNew({ files }: { files: ProgressFile[] }) {
  // Read once from this browser's last visit; the new snapshot is saved when they dismiss, so a refresh does not hide it unseen.
  const [seen] = useState<Seen | null>(() => read<Seen | null>(SEEN, null));
  const [acked, setAcked] = useState<string[]>(() => read<string[]>(ACK, []));
  const [hidden, setHidden] = useState(false);
  const [first] = useState(() => seen === null);
  const celebrate = toCelebrate(files, acked, first ? 2 : 3);
  const changes = hidden ? [] : changesSince(files, seen);
  const dismiss = () => { setHidden(true); write(SEEN, snapshot(files)); };
  const ackClosed = (id: string) => { const next = [...acked, id]; setAcked(next); write(ACK, next); };
  if (first && files.length > 0 && celebrate.length === 0) write(SEEN, snapshot(files));
  if (celebrate.length === 0 && changes.length === 0) return null;
  return (
    <div className="space-y-3" aria-label="What is new">
      {celebrate.map((f) => (
        <section key={f.id} role="status" className="rounded-2xl border border-emerald-300 bg-gradient-to-r from-emerald-50 to-white p-5 flex flex-wrap items-center gap-4">
          <span aria-hidden className="text-4xl">🎉</span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-emerald-900">Congratulations! {f.label} is closed.</h2>
            <p className="text-sm text-emerald-900/80">{f.role === 'client' ? 'Your coordinator and you both confirmed it, and the file is complete.' : 'You and the agent both confirmed it. The file is complete and your payout is on its way.'}</p>
          </div>
          <div className="flex items-center gap-3">
            <Link href={f.role === 'client' ? `/dashboard/managed/invoices/${f.id}` : `/dashboard/managed/closed/${f.id}`} onClick={() => ackClosed(f.id)} className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold">{f.role === 'client' ? 'View invoice' : 'View payout'}</Link>
            <button type="button" className="text-xs text-emerald-900/70 hover:underline" onClick={() => ackClosed(f.id)}>Dismiss</button>
          </div>
        </section>
      ))}
      {changes.length > 0 && (
        <section className={`${cardCls} !border-[#2563eb]/40`}>
          <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-bold text-slate-100">What is new since you last looked</h2><button type="button" className="text-xs text-slate-400 hover:text-slate-200" onClick={dismiss}>Mark all seen</button></div>
          <ul className="mt-2 space-y-1.5">
            {changes.map((c) => <li key={c.id}><Link href={c.href} className="flex flex-wrap items-baseline gap-x-2 text-sm hover:underline"><b className="text-slate-100">{c.label}</b><span className="text-slate-300">{c.text}</span></Link></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
