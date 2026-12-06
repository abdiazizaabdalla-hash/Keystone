'use client';
import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { btnCls, cardCls, inputCls, post } from './shared';
import { Avatar } from './CoordinatorProfile';

interface Loaded { email: string; fullName: string; businessName: string; phone: string; coordinator: { bio: string; years: number; website: string; photoUrl: string; status: string } | null }

export default function ManagedProfileForm() {
  const [d, setD] = useState<Loaded | null>(null);
  const [f, setF] = useState({ fullName: '', businessName: '', phone: '', bio: '', website: '', years: '0', photoUrl: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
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
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    const r = await post('/api/managed/profile', { ...f, years: Number(f.years), ...(tc ? { photoUrl: f.photoUrl } : {}) });
    setMsg(r.ok ? { ok: true, text: 'Saved. This is what the people you work with will see.' } : { ok: false, text: String(r.data.error || 'Could not save.') });
    setBusy(false);
  };
  return (
    <form onSubmit={save} className="max-w-2xl space-y-4">
      <header><h1 className="text-2xl font-bold text-slate-100">Your profile</h1><p className="text-sm text-slate-400">{tc ? 'Agents and brokerages see this when you are matched with them.' : 'Coordinators see this when they are matched with your files.'}</p></header>
      <section className={`${cardCls} space-y-4`}>
        <div className="flex items-center gap-4"><Avatar name={f.fullName || d.email} photoUrl={f.photoUrl || null} size={64} /><p className="text-sm text-slate-400">{d.email}<br /><span className="text-xs">Your login email. Change it in Profile and billing.</span></p></div>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs text-slate-400">Your name<input required className={inputCls} value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></label>
          <label className="text-xs text-slate-400">{tc ? 'Business name' : 'Brokerage or business name'}<input className={inputCls} placeholder={tc ? 'Okafor Closings LLC' : 'Your brokerage'} value={f.businessName} onChange={(e) => setF({ ...f, businessName: e.target.value })} /></label>
          <label className="text-xs text-slate-400">Phone<input className={inputCls} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
          {tc && <label className="text-xs text-slate-400">Years of experience<input type="number" min={0} max={60} className={inputCls} value={f.years} onChange={(e) => setF({ ...f, years: e.target.value })} /></label>}
          {tc && <label className="text-xs text-slate-400">Website<input className={inputCls} placeholder="https://yourbusiness.com" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></label>}
          {tc && <label className="text-xs text-slate-400">Photo link (https)<input className={inputCls} placeholder="https://…/photo.jpg" value={f.photoUrl} onChange={(e) => setF({ ...f, photoUrl: e.target.value })} /></label>}
        </div>
        {tc && <label className="text-xs text-slate-400 block">About you<textarea rows={4} className={inputCls} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></label>}
        <div className="flex items-center gap-3"><button disabled={busy} className={btnCls}>{busy ? 'Saving…' : 'Save profile'}</button>{msg && <p role="status" className={`text-sm ${msg.ok ? 'text-emerald-600' : 'text-red-600'}`}>{msg.text}</p>}</div>
      </section>
    </form>
  );
}
