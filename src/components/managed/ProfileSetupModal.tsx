'use client';
import { useEffect, useState } from 'react';
import PhoneInput from '@/components/PhoneInput';
import { authFetch } from '@/lib/authClient';
import { Avatar } from './CoordinatorProfile';
import { btnCls, inputCls, post } from './shared';

interface Loaded { avatarUrl?: string; email: string; fullName: string; businessName: string; phone: string; coordinator: { bio: string; years: number; website: string; photoUrl: string } | null }

// A coordinator's first profile setup in one place: photo, name, phone and a short bio, then a plain "Done" screen.
export default function ProfileSetupModal({ onClose }: { onClose: () => void }) {
  const [d, setD] = useState<Loaded | null>(null);
  const [f, setF] = useState({ fullName: '', businessName: '', phone: '', bio: '', website: '', years: '0' });
  const [photo, setPhoto] = useState<string | null>(null);
  const [upBusy, setUpBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    let live = true;
    authFetch('/api/managed/profile').then((r) => r.json()).then((x: Loaded) => {
      if (!live) return;
      setD(x);
      setPhoto(x.avatarUrl || x.coordinator?.photoUrl || null);
      setF({ fullName: x.fullName || '', businessName: x.businessName || '', phone: x.phone || '', bio: x.coordinator?.bio ?? '', website: x.coordinator?.website ?? '', years: String(x.coordinator?.years ?? 0) });
    }).catch(() => live && setErr('Could not load your profile.'));
    return () => { live = false; };
  }, []);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUpBusy(true); setErr('');
    const fd = new FormData(); fd.append('file', file);
    const res = await authFetch('/api/managed/profile/photo', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (res.ok && typeof data.url === 'string') { setPhoto(data.url); window.dispatchEvent(new Event('managed-avatar-changed')); }
    else setErr(String(data.error || 'Could not upload that photo.'));
    setUpBusy(false);
  };

  const missing = [!photo && 'a photo', !f.fullName.trim() && 'your name', !f.phone.trim() && 'a phone number', !f.bio.trim() && 'a short bio'].filter(Boolean) as string[];
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (missing.length) { setErr(`Still needed: ${missing.join(', ')}.`); return; }
    setBusy(true); setErr('');
    const r = await post('/api/managed/profile', { ...f, years: Number(f.years), photoUrl: undefined });
    setBusy(false);
    if (!r.ok) { setErr(String(r.data.error || 'Could not save.')); return; }
    window.dispatchEvent(new Event('managed-avatar-changed'));
    setDone(true);
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Set up your profile">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        {done ? (
          <div className="text-center py-6">
            <div aria-hidden className="mx-auto mb-4 w-16 h-16 rounded-full bg-emerald-600 text-white grid place-items-center text-3xl font-bold">✓</div>
            <h2 className="text-xl font-bold text-slate-100">Done. Your profile is set up.</h2>
            <p className="text-sm text-slate-400 mt-2">Agents and brokerages will see your photo, name and bio when you are matched with them.</p>
            <button type="button" className={`${btnCls} mt-5`} onClick={onClose}>Continue</button>
          </div>
        ) : !d ? (
          <p className="text-sm text-slate-400">{err || 'Loading…'}</p>
        ) : (
          <form onSubmit={save} className="space-y-4">
            <header>
              <h2 className="text-xl font-bold text-slate-100">Set up your profile</h2>
              <p className="text-sm text-slate-400">Add a photo, your name and a short bio. This is what agents see when you are matched.</p>
            </header>
            <div className="flex items-center gap-4">
              <Avatar name={f.fullName || d.email} photoUrl={photo} size={72} />
              <div className="text-sm text-slate-400">
                <label className="inline-block cursor-pointer">
                  <span className="mg-btn-line px-3 py-1.5 text-sm rounded-lg inline-block">{upBusy ? 'Uploading…' : photo ? 'Change photo' : 'Upload a photo'}</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={upBusy} onChange={(e) => upload(e.target.files?.[0])} />
                </label>
                <p className="text-xs mt-1">{photo ? '✓ Photo uploaded' : 'PNG, JPG or WebP'}</p>
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-xs text-slate-400">Your name<input className={inputCls} value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></label>
              <label className="text-xs text-slate-400">Phone<PhoneInput className={inputCls} value={f.phone} onValueChange={(phone) => setF({ ...f, phone })} /></label>
              <label className="text-xs text-slate-400">Business name (optional)<input className={inputCls} value={f.businessName} onChange={(e) => setF({ ...f, businessName: e.target.value })} /></label>
              <label className="text-xs text-slate-400">Years of experience<input type="number" min={0} max={60} className={inputCls} value={f.years} onChange={(e) => setF({ ...f, years: e.target.value })} /></label>
            </div>
            <label className="text-xs text-slate-400 block">Short bio<textarea rows={4} className={inputCls} placeholder="A few sentences about your experience and how you work." value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></label>
            {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
            <div className="flex items-center gap-3">
              <button disabled={busy || upBusy} className={btnCls}>{busy ? 'Saving…' : 'Save profile'}</button>
              <button type="button" className="text-sm text-slate-400 hover:text-slate-200" onClick={onClose}>Not now</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
