'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { authFetch } from '@/lib/authClient';
import { cityStateFrom } from '@/lib/managed/address';
import { MANAGED_DEAL_TYPES } from '@/lib/managed/types';
import { btnCls, inputCls, post } from './shared';

const KEY = 'rm-link-token';
type Info = { email: string; name: string; kind: 'transaction' | 'listing'; address: string; keyDate: string };

function Inner() {
  const router = useRouter();
  const params = useSearchParams();
  const [token, setToken] = useState('');
  const [info, setInfo] = useState<Info | null>(null);
  const [err, setErr] = useState('');
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [me, setMe] = useState('');
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ city: '', state: '', dealType: 'Resale', side: '', keyDate: '' });

  useEffect(() => {
    let t = params.get('t') || '';
    try { if (t) localStorage.setItem(KEY, t); else t = localStorage.getItem(KEY) || ''; } catch { /* storage blocked */ }
    if (!t) { setErr('This page needs a hand-off link from RelayTC.'); return; }
    setToken(t);
    (async () => {
      const r = await fetch('/api/managed/link/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: t }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { try { localStorage.removeItem(KEY); } catch { /* ignore */ } setErr(d.error || 'This hand-off link is not valid.'); return; }
      setInfo(d);
      const cs = cityStateFrom(d.address);
      setF((x) => ({ ...x, city: cs.city, state: cs.state, keyDate: d.keyDate || '' }));
      try {
        if (!localStorage.getItem('auth_token')) { setSignedIn(false); return; }
        const u = await authFetch('/api/managed/mine');
        if (!u.ok) { setSignedIn(false); return; }
        const who = await authFetch('/api/auth/me').then((x) => (x.ok ? x.json() : null)).catch(() => null);
        setMe(String(who?.user?.email || who?.email || ''));
        setSignedIn(true);
      } catch { setSignedIn(false); }
    })();
  }, [params]);

  const send = async () => {
    setBusy(true); setErr('');
    const r = await post('/api/managed/link/claim', { token, ...f, side: f.side || undefined });
    setBusy(false);
    if (!r.ok) { setErr(String(r.data.error)); return; }
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    router.push('/dashboard/managed');
  };

  const wrongAccount = signedIn && info && me && me.toLowerCase() !== info.email.toLowerCase();
  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg mg-card p-6">
        <p className="text-xs font-semibold tracking-wide text-blue-400 uppercase mb-2">From RelayTC</p>
        <h1 className="text-2xl font-semibold text-slate-100 mb-1">Hand off this file to RelayManaged</h1>
        {err && <p className="text-sm text-red-400 mt-3" role="alert">{err}</p>}
        {!info && !err && <p className="text-sm text-slate-400 mt-3">Checking your link…</p>}
        {info && (
          <>
            <p className="text-sm text-slate-300 mt-2">{info.address || (info.kind === 'listing' ? 'Your listing' : 'Your transaction')}</p>
            {signedIn === false && (
              <div className="mt-5 space-y-3">
                <p className="text-sm text-slate-400">Create your RelayManaged account with <b className="text-slate-200">{info.email}</b> to send this file to a coordinator. Your file details come with you.</p>
                <Link href={`/auth?mode=signup&as=agent&email=${encodeURIComponent(info.email)}`} className={`${btnCls} inline-block`}>Create your account</Link>
                <p className="text-xs text-slate-500">Already have one? <Link href={`/auth?email=${encodeURIComponent(info.email)}`} className="text-blue-400 underline">Sign in</Link>. You will come straight back here.</p>
              </div>
            )}
            {wrongAccount && <p className="text-sm text-amber-400 mt-4">You are signed in as {me}. This file belongs to {info.email}. Sign out and sign in with that email to continue.</p>}
            {signedIn && !wrongAccount && (
              <div className="mt-5 grid grid-cols-2 gap-3">
                <label className="text-xs text-slate-400">City<input className={inputCls} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
                <label className="text-xs text-slate-400">State<input className={inputCls} maxLength={2} value={f.state} onChange={(e) => setF({ ...f, state: e.target.value.toUpperCase() })} /></label>
                <label className="text-xs text-slate-400">Deal type<select className={inputCls} value={f.dealType} onChange={(e) => setF({ ...f, dealType: e.target.value })}>{MANAGED_DEAL_TYPES.map((d) => <option key={d}>{d}</option>)}</select></label>
                <label className="text-xs text-slate-400">Side<select className={inputCls} value={f.side} onChange={(e) => setF({ ...f, side: e.target.value })}><option value="">Not sure</option><option>Buyer</option><option>Seller</option></select></label>
                <label className="text-xs text-slate-400 col-span-2">{info.kind === 'listing' ? 'Go-live date' : 'Closing date'}<input type="date" className={inputCls} value={f.keyDate} onChange={(e) => setF({ ...f, keyDate: e.target.value })} /></label>
                <button className={`${btnCls} col-span-2`} disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send to a coordinator'}</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function LinkClient() { return <Suspense fallback={null}><Inner /></Suspense>; }
