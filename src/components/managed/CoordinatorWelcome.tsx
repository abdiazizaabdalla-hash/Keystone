'use client';
import { useEffect, useState } from 'react';
import { OFFER_HOURS } from '@/lib/managed/types';
import { authFetch } from '@/lib/authClient';
import { setupSteps, type Prof } from '@/lib/managed/setupSteps';
import ProfileSetupModal from './ProfileSetupModal';
import { cardCls } from './shared';

// The top of a new coordinator's home while they have no files yet: a thank-you, where they stand, and what happens next.
export default function CoordinatorWelcome({ name, available, capacity, onTour }: { name: string | null; available: boolean; capacity: number; onTour?: () => void }) {
  const first = (name || '').trim().split(/\s+/)[0];
  const [p, setP] = useState<Prof | null>(null);
  const [open, setOpen] = useState(false);
  // The profile step ticks itself: re-read the profile when a photo or profile is saved, and when the person comes back to this tab.
  useEffect(() => {
    let live = true;
    const load = () => { authFetch('/api/managed/profile').then((r) => r.json()).then((d) => { if (live && !d.error) setP(d); }).catch(() => {}); };
    load();
    window.addEventListener('managed-avatar-changed', load);
    window.addEventListener('focus', load);
    return () => { live = false; window.removeEventListener('managed-avatar-changed', load); window.removeEventListener('focus', load); };
  }, []);
  const profileDone = p ? setupSteps('coordinator', p, { hasFiles: false, approved: true }).slice(0, 2).every((s) => s.done) : false;
  const steps = [
    { title: 'Approved', note: 'You are in the network', done: true, action: false },
    { title: 'Set up your profile', note: profileDone ? 'Photo, name and bio added' : 'Name, photo and short bio', done: profileDone, action: true },
    { title: 'Receiving files', note: available ? `Up to ${capacity} a month` : 'Paused. Switch back on any time', done: available, action: false },
  ];
  return (
    <section aria-label="Welcome" className={`${cardCls} !p-6 sm:!p-7 border-l-4 !border-l-[#2563eb]`}>
      <p className="text-xs font-semibold tracking-wider uppercase text-[#2563eb] mb-1">Welcome</p>
      <h2 className="text-xl sm:text-2xl font-bold text-slate-100">Thank you for joining RelayManaged{first ? `, ${first}` : ''}.</h2>
      <p className="text-sm text-slate-300 mt-2 max-w-2xl">
        {available
          ? `You are live. When an agent or brokerage hands off a file in your states, you will get an offer here and by email. Accept within ${OFFER_HOURS} hours, or it moves to the next coordinator.`
          : 'You are approved. Finish setting up and sign the agreement below. We then offer you files automatically by state and deal type, and you are paid every other week for files marked Clear to Close.'}
      </p>
      <ol className="grid sm:grid-cols-3 gap-3 mt-5">
        {steps.map((s, i) => (
          <li key={s.title} className="flex items-start gap-3 rounded-xl bg-[#eef2f8] px-3 py-2.5">
            <span aria-hidden className={`mt-0.5 w-6 h-6 shrink-0 rounded-full grid place-items-center text-xs font-bold ${s.done ? 'bg-emerald-600 text-white' : 'border border-[#94a3b8] text-slate-500'}`}>{s.done ? '✓' : i + 1}</span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-slate-100">{s.title}</span>
              <span className="block text-xs text-slate-400">{s.note}</span>
              {s.action && !s.done && <button type="button" onClick={() => setOpen(true)} className="mt-2 rounded-lg bg-blue-500 hover:bg-blue-400 px-3 py-1.5 text-xs font-semibold text-white transition">Set up profile</button>}
              {s.action && s.done && <button type="button" onClick={() => setOpen(true)} className="mt-1 text-xs text-[#2563eb] hover:underline">Edit</button>}
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3 mt-4">
        {onTour && <button type="button" onClick={onTour} className="rounded-lg border border-[#2563eb] px-3 py-2 text-sm font-semibold text-[#2563eb] hover:bg-blue-50">Take the tour</button>}
        <p className="text-xs text-slate-400">No files yet. The first one will appear on this page as soon as it is offered to you.</p>
      </div>
      {open && <ProfileSetupModal onClose={() => setOpen(false)} />}
    </section>
  );
}
