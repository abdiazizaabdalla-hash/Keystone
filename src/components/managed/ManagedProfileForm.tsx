'use client';
import PhoneInput from '@/components/PhoneInput';
import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { btnCls, cardCls, inputCls, post } from './shared';
import { Avatar } from './CoordinatorProfile';

interface Loaded { avatarUrl?: string; email: string; fullName: string; businessName: string; phone: string; coordinator: { bio: string; years: number; website: string; photoUrl: string; status: string } | null }

export default function ManagedProfileForm() {
  const [d, setD] = useState<Loaded | null>(null);
  const [f, setF] = useState({ fullName: '', businessName: '', phone: '', bio: '', website: '', years: '0', photoUrl: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [upBusy, setUpBusy] = useState(false);
  useEffect(() => {
    let live = true;
    authFetch('/api/managed/profile').then((r) => r.json()).then((x: Loaded) => {
      if (!live) return;
      setD(x);
      setF({ fullName: x.fullName, businessName: x.businessName, phone: x.phone, bio: x.coordinator?.bio ?? '', website: x.coordinator?.website ?? '', years: String(x.coordinator?.years ?? 0), photoUrl: x.coordinator?.photoUrl ?? '' });
    }).catch(() => live && setMsg({ ok: false, text: 'Could not load your profile.' }));
    return () => { live = false; };
  }, []);
  if (!d) return <p className="p-6 text-sm text-slate-400">{msg?.text ?? 'Loading…'}</p>;
  const tc = Boolean(d.coordinator);
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUpBusy(true); setMsg(null);
    const fd = new FormData(); fd.append('file', file);
    const res = await authFetch('/api/managed/profile/photo', { method: 'POST', body: fd });
    const data = await res.json().catch(() => ({}));
    if (res.ok && typeof data.url === 'string') { setPhoto(data.url); window.dispatchEvent(new Event('managed-avatar-changed')); setMsg({ ok: true, text: 'Photo updated.' }); }
    else setMsg({ ok: false, text: String(data.error || 'Could not upload that photo.') });
    setUpBusy(false);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    const r = await post('/api/managed/profile', { ...f, years: Number(f.years), photoUrl: undefined });
    if (r.ok) window.dispatchEvent(new Event('managed-avatar-changed'));
    setMsg(r.ok ? { ok: true, text: 'Saved. This is what the people you work with will see.' } : { ok: false, text: String(r.data.error || 'Could not save.') });
    setBusy(false);
  };
  return (
    <form onSubmit={save} className="max-w-2xl space-y-4">
      <header><h1 className="text-2xl font-bold text-slate-100">Your profile</h1><p className="text-sm text-slate-400">{tc ? 'Agents and brokerages see this when you are matched with them.' : 'Coordinators see this when they are matched with your files.'}</p></header>
      <section className={`${cardCls} space-y-4`}>
        <div className="flex items-center gap-4"><Avatar name={f.fullName || d.email} photoUrl={photo ?? (d.avatarUrl || f.photoUrl || null)} size={72} /><div className="text-sm text-slate-400"><label className="inline-block cursor-pointer"><span className="mg-btn-line px-3 py-1.5 text-sm rounded-lg inline-block">{upBusy ? 'Uploading…' : 'Change photo'}</span><input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={upBusy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label><p className="mt-1">{d.email}</p><p className="text-xs">PNG, JPEG or WebP, up to 2 MB. Your login email is changed in Profile and billing.</p></div></div>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs text-slate-400">Your name<input required className={inputCls} value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></label>
          <label className="text-xs text-slate-400">{tc ? 'Business name' : 'Brokerage or business name'}<input className={inputCls} placeholder={tc ? 'Okafor Closings LLC' : 'Your brokerage'} value={f.businessName} onChange={(e) => setF({ ...f, businessName: e.target.value })} /></label>
          <label className="text-xs text-slate-400">Phone<PhoneInput className={inputCls} value={f.phone} onValueChange={(phone) => setF({ ...f, phone })} /></label>
          {tc && <label className="text-xs text-slate-400">Years of experience<input type="number" min={0} max={60} className={inputCls} value={f.years} onChange={(e) => setF({ ...f, years: e.target.value })} /></label>}
          {tc && <label className="text-xs text-slate-400">Website<input className={inputCls} placeholder="https://yourbusiness.com" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></label>}
        </div>
        {tc && <label className="text-xs text-slate-400 block">About you<textarea rows={4} className={inputCls} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></label>}
        <div className="flex items-center gap-3"><button disabled={busy} className={btnCls}>{busy ? 'Saving…' : 'Save profile'}</button>{msg && <p role="status" className={`text-sm ${msg.ok ? 'text-emerald-600' : 'text-red-600'}`}>{msg.text}</p>}</div>
      </section>
    </form>
  );
}
