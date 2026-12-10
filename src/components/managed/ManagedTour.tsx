'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authFetch } from '@/lib/authClient';

export type TourRole = 'agent' | 'broker' | 'coordinator' | 'admin';
type Step = { title: string; body: string; href?: string; cta?: string };

// Every step is about RelayManaged only: handing a file off, the coordinator who takes it, and the shared file workspace.
const STEPS: Record<TourRole, Step[]> = {
  agent: [
    { title: 'Welcome to RelayManaged', body: 'Hand a file to a vetted independent coordinator and keep working with your clients. Your coordinator handles the checklist, documents and deadlines. You see every step.' },
    { title: 'Your Home', body: 'Home lists every file you have handed off, with who has it and what happens next. A banner tells you when a coordinator accepts.', href: '/dashboard/managed', cta: 'Open Home' },
    { title: 'Hand off a file', body: 'Pick one of your files, or start a new request by entering the city, deal type and key date. The first available coordinator who accepts is added to your file.', href: '/dashboard/managed', cta: 'Go to Home' },
    { title: 'Approve the setup', body: 'Once your coordinator is on the file, check that the parties, dates and checklist are right and approve it with one click. You can change anything later.', href: '/dashboard/transactions', cta: 'See your files' },
    { title: 'Work in one shared file', body: 'Documents, signatures, the checklist and messages all live in the file. You, your client and your coordinator see the same thing.', href: '/dashboard/transactions', cta: 'Open a file' },
    { title: 'Message in one place', body: 'Use Messages to reach your coordinator and clients. Replies stay with the file, so nothing gets lost in email.', href: '/dashboard/messages', cta: 'Open Messages' },
    { title: 'Confirm the work is done', body: 'When the file is Clear to Close, the coordinator marks it and you confirm it. Your coordinator is paid in the next biweekly payout after both sides confirm.' },
    { title: 'Payments', body: 'Payments shows each fee, whether it is paid, and a link to every invoice. You can restart this tour any time from the Guided tour button.', href: '/dashboard/managed/payments', cta: 'Open Payments' },
  ],
  broker: [
    { title: 'Welcome to RelayManaged', body: 'Send overflow files to vetted coordinators without hiring. You pay one flat fee per file. Your agents keep working in their own files.' },
    { title: 'Your Home', body: 'Home shows every file your brokerage has handed off, grouped by stage, with the fee for each.', href: '/dashboard/managed', cta: 'Open Home' },
    { title: 'Hand off an agent file', body: 'Choose a file from an agent on your roster, or request a coordinator before the file exists. You are the payer and the agent stays the owner.', href: '/dashboard/managed', cta: 'Go to Home' },
    { title: 'Watch progress', body: 'Open any file to see its checklist, documents and messages. You never have to ask for a status update.', href: '/dashboard/transactions', cta: 'See files' },
    { title: 'Messages', body: 'Your agents, their clients and the coordinator talk inside the file. You can read along at any time.', href: '/dashboard/messages', cta: 'Open Messages' },
    { title: 'Confirm completion and billing', body: 'When the work on a file is complete, confirm it once. The fee is invoiced after both sides confirm.' },
    { title: 'Payments', body: 'Payments lists every invoice with a link to view and pay it, plus what is coming at closing. Restart this tour any time from the Guided tour button.', href: '/dashboard/managed/payments', cta: 'Open Payments' },
  ],
  coordinator: [
    { title: 'Welcome to the coordinator network', body: 'Take managed files from brokerages and agents, work them in the same file screens, and get paid per file after closing.' },
    { title: 'Your Home', body: 'Open offers appear at the top with the payout. The first coordinator to accept gets the file, so check back often.', href: '/dashboard/managed', cta: 'Open Home' },
    { title: 'Accept a file', body: 'Review the city, deal type and key date, then accept. You are added to the file straight away and the client is notified.', href: '/dashboard/managed', cta: 'See offers' },
    { title: 'Work the checklist', body: 'Order title, track the option period, collect documents and send signing requests. Everything you complete shows for the client.', href: '/dashboard/transactions', cta: 'Open your files' },
    { title: 'Message the client', body: 'Talk to the agent and their client inside the file. One thread per file, with documents attached.', href: '/dashboard/messages', cta: 'Open Messages' },
    { title: 'Closing and payout', body: 'After the client confirms the closing and you confirm it too, your payout is released.' },
    { title: 'Get paid', body: 'Connect Stripe once under Payments. Payouts for closed files go to your bank, and anything that was waiting is sent as soon as you are connected.', href: '/dashboard/managed/payments', cta: 'Open Payments' },
  ],
  admin: [
    { title: 'Welcome, admin', body: 'You approve coordinators, watch every managed file and handle anything that needs attention.' },
    { title: 'Managed admin', body: 'Review applications, approve or waitlist coordinators and see capacity by state.', href: '/dashboard/admin/managed', cta: 'Open Managed admin' },
    { title: 'Files that need attention', body: 'Unfilled, disputed and paused files are listed first. Reassign or contact the parties from here.', href: '/dashboard/admin/managed', cta: 'See files' },
    { title: 'Pricing and payouts', body: 'The default is a $500 fee and a $190 payout per transaction. Listings pay the coordinator $90. A customer can have its own pricing. Payouts and ledger entries are listed per file.', href: '/dashboard/admin/managed', cta: 'See pricing' },
    { title: 'Home', body: 'Home shows the same view your customers see, so you can check what they are looking at. You can restart this tour any time from the Guided tour button.', href: '/dashboard/managed', cta: 'Open Home' },
  ],
};

const key = (uid: string | null) => `rm_tour_done_${uid || 'anon'}`;

// The tour opens by itself only once per account on this device: it is marked as seen the moment it opens, so closing it any way
// (the X, clicking outside, finishing) never brings it back at the next login. The Guided tour button always opens it.
export function tourSeen(uid: string | null) {
  if (!uid) return true;
  try { return localStorage.getItem(key(uid)) === '1'; } catch { return true; }
}
export function markTourSeen(uid: string | null) {
  if (!uid) return;
  try { localStorage.setItem(key(uid), '1'); } catch { /* ignore */ }
}

export default function ManagedTour({ open, onClose, isAdmin, brokerOwner }: { open: boolean; onClose: () => void; isAdmin: boolean; brokerOwner: boolean | null }) {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [role, setRole] = useState<TourRole | null>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    (async () => {
      let r: TourRole = isAdmin ? 'admin' : brokerOwner === true ? 'broker' : 'agent';
      if (!isAdmin) {
        try {
          const res = await authFetch('/api/managed/offers');
          if (res.ok) { const d = await res.json(); if (d.coordinator && (d.coordinator.status === 'active' || d.coordinator.status === 'paused')) r = 'coordinator'; }
        } catch { /* keep the guess */ }
      }
      if (alive) { setRole(r); setI(0); }
    })();
    return () => { alive = false; };
  }, [open, isAdmin, brokerOwner]);

  if (!open || !role) return null;
  const steps = STEPS[role];
  const s = steps[i];
  const last = i === steps.length - 1;
  const finish = () => {
    markTourSeen(localStorage.getItem('user_id'));
    onClose();
  };
  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-label="RelayManaged tour">
      <div className="mg-card w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold tracking-wide uppercase text-blue-400">RelayManaged tour · {i + 1} of {steps.length}</span>
          <button type="button" onClick={finish} className="text-xs text-slate-400 hover:text-slate-200">Skip</button>
        </div>
        <div className="flex gap-1 mb-4" aria-hidden>{steps.map((_, n) => <span key={n} className={`h-1 flex-1 rounded-full ${n <= i ? 'bg-blue-500' : 'bg-slate-300/60'}`} />)}</div>
        <h2 className="text-xl font-bold text-slate-100 mb-2">{s.title}</h2>
        <p className="text-sm text-slate-300 leading-relaxed">{s.body}</p>
        <div className="flex flex-wrap items-center gap-2 mt-5">
          {s.href && <button type="button" onClick={() => router.push(s.href!)} className="mg-btn-line">{s.cta || 'Take me there'}</button>}
          <span className="flex-1" />
          {i > 0 && <button type="button" onClick={() => setI(i - 1)} className="mg-btn-line">Back</button>}
          <button type="button" onClick={() => (last ? finish() : setI(i + 1))} className="px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold rounded-lg transition">{last ? 'Done' : 'Next'}</button>
        </div>
      </div>
    </div>
  );
}
