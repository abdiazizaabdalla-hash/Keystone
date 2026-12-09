'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { btnCls, cardCls, post } from './shared';
import { setupSteps, type Prof } from '@/lib/managed/setupSteps';
import AgreementModal from './AgreementModal';
import ProfileSetupModal from './ProfileSetupModal';

export default function SetupChecklist({ kind, hasFiles, approved }: { kind: 'agent' | 'coordinator'; hasFiles: boolean; approved: boolean }) {
  const [p, setP] = useState<Prof | null>(null);
  const [cap, setCap] = useState<{ available: boolean; capacity: number } | null>(null);
  const [welcome] = useState(() => { try { return new URLSearchParams(window.location.search).get('welcome') === '1'; } catch { return false; } });
  const [busy, setBusy] = useState(false);
  const [signing, setSigning] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(`mg-setup-${kind}`) === '1'; } catch { return false; } });
  useEffect(() => {
    let live = true;
    const load = () => {
      authFetch('/api/managed/profile').then((r) => r.json()).then((d) => { if (live && !d.error) setP(d); }).catch(() => {});
      if (kind === 'coordinator') authFetch('/api/managed/capacity').then((r) => r.json()).then((d) => { if (live && !d.error) setCap({ available: Boolean(d.available), capacity: Number(d.capacity) || 5 }); }).catch(() => {});
    };
    load();
    window.addEventListener('managed-avatar-changed', load);
    window.addEventListener('focus', load);
    return () => { live = false; window.removeEventListener('managed-avatar-changed', load); window.removeEventListener('focus', load); };
  }, [kind]);
  const takeFiles = async () => {
    setBusy(true);
    const r = await post('/api/managed/capacity', { available: true });
    if (r.ok) setCap((c) => ({ available: true, capacity: c?.capacity ?? 5 }));
    else if (r.data.code === 'agreement') setSigning(true);
    setBusy(false);
  };
  if (!p || hidden) return null;
  const steps = setupSteps(kind, p, { hasFiles, approved, available: cap?.available, capacity: cap?.capacity });
  if (steps.every((s) => s.done)) return null;
  const done = steps.filter((s) => s.done).length;
  return (
    <section aria-label="Set up your account" className={`${cardCls} space-y-3`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">{kind === 'agent' ? 'Get ready to hand off your first file' : welcome ? 'Welcome to RelayManaged. Get ready to receive files' : 'Get ready to receive files'}</h2>
          <p className="text-xs text-slate-400">{done} of {steps.length} done</p>
        </div>
        <button type="button" className="text-xs text-slate-400 hover:text-slate-200" onClick={() => { try { localStorage.setItem(`mg-setup-${kind}`, '1'); } catch {} setHidden(true); }}>Hide</button>
      </div>
      <ol className="space-y-2">
        {steps.map((s) => (
          <li key={s.id}>
            {s.action === 'take-files' && !s.done ? (
              <div className="flex items-start justify-between gap-3 rounded-lg px-2 py-1.5">
                <span><span className="block text-sm font-medium text-slate-100">{s.title}</span><span className="block text-xs text-slate-400">{s.hint}</span></span>
                <button type="button" disabled={busy} onClick={takeFiles} className={btnCls}>{busy ? 'Saving…' : 'Start receiving files'}</button>
              </div>
            ) : kind === 'coordinator' && (s.id === 'profile' || s.id === 'photo') && !s.done ? (
              <div className="flex items-start justify-between gap-3 rounded-lg px-2 py-1.5">
                <span className="flex items-start gap-3"><span aria-hidden className="mt-0.5 w-5 h-5 shrink-0 rounded-full border border-[#94a3b8] text-transparent grid place-items-center text-[11px] font-bold">✓</span><span><span className="block text-sm font-medium text-slate-100">{s.title}</span><span className="block text-xs text-slate-400">{s.hint}</span></span></span>
                <button type="button" onClick={() => setProfileOpen(true)} className={btnCls}>Set up</button>
              </div>
            ) : (
            <Link href={s.href} className="flex items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-[#eef2f8]">
              <span aria-hidden className={`mt-0.5 w-5 h-5 shrink-0 rounded-full border grid place-items-center text-[11px] font-bold ${s.done ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-[#94a3b8] text-transparent'}`}>✓</span>
              <span><span className={`block text-sm font-medium ${s.done ? 'text-slate-400 line-through' : 'text-slate-100'}`}>{s.title}</span><span className="block text-xs text-slate-400">{s.hint}</span></span>
            </Link>
            )}
          </li>
        ))}
      </ol>
      {profileOpen && <ProfileSetupModal onClose={() => setProfileOpen(false)} />}
      {signing && <AgreementModal onClose={() => setSigning(false)} onSigned={() => { setSigning(false); takeFiles(); }} />}
    </section>
  );
}
