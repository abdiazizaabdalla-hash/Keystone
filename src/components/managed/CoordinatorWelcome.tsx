'use client';
import { OFFER_HOURS } from '@/lib/managed/types';
import { cardCls } from './shared';

// The top of a new coordinator's home while they have no files yet: a thank-you, where they stand, and what happens next.
export default function CoordinatorWelcome({ name, available, capacity, onTour }: { name: string | null; available: boolean; capacity: number; onTour?: () => void }) {
  const first = (name || '').trim().split(/\s+/)[0];
  const steps = [
    { title: 'Approved', note: 'You are in the network', done: true },
    { title: 'Set up your profile', note: 'Name, photo and short bio', done: false, soft: true },
    { title: 'Receiving files', note: available ? `Up to ${capacity} a month` : 'Switch on when you are ready', done: available },
  ];
  return (
    <section aria-label="Welcome" className={`${cardCls} !p-6 sm:!p-7 border-l-4 !border-l-[#2563eb]`}>
      <p className="text-xs font-semibold tracking-wider uppercase text-[#2563eb] mb-1">Welcome</p>
      <h2 className="text-xl sm:text-2xl font-bold text-slate-100">Thank you for joining RelayManaged{first ? `, ${first}` : ''}.</h2>
      <p className="text-sm text-slate-300 mt-2 max-w-2xl">
        {available
          ? `You are live. When an agent or brokerage hands off a file in your states, you will get an offer here and by email. Accept within ${OFFER_HOURS} hours, or it moves to the next coordinator.`
          : 'You are approved. Finish setting up below, then switch on Start receiving files. We offer files by state and deal type, and you are paid per file after closing.'}
      </p>
      <ol className="grid sm:grid-cols-3 gap-3 mt-5">
        {steps.map((s, i) => (
          <li key={s.title} className="flex items-start gap-3 rounded-xl bg-[#eef2f8] px-3 py-2.5">
            <span aria-hidden className={`mt-0.5 w-6 h-6 shrink-0 rounded-full grid place-items-center text-xs font-bold ${s.done ? 'bg-emerald-600 text-white' : 'border border-[#94a3b8] text-slate-500'}`}>{s.done ? '✓' : i + 1}</span>
            <span><span className="block text-sm font-semibold text-slate-100">{s.title}</span><span className="block text-xs text-slate-400">{s.note}</span></span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3 mt-4">
        {onTour && <button type="button" onClick={onTour} className="rounded-lg border border-[#2563eb] px-3 py-2 text-sm font-semibold text-[#2563eb] hover:bg-blue-50">Take the tour</button>}
        <p className="text-xs text-slate-400">No files yet. The first one will appear on this page as soon as it is offered to you.</p>
      </div>
    </section>
  );
}
