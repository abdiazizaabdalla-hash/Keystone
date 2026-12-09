'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { authFetch } from '@/lib/authClient';

const KEY = 'rmr-link-token';
// Display only. The server checks the signature when the person confirms.
function peek(t: string): { email?: string } | null {
  try { return JSON.parse(atob(t.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return null; }
}

function Inner() {
  const router = useRouter();
  const params = useSearchParams();
  const [token, setToken] = useState('');
  const [me, setMe] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<{ plan: string; managedEmail: string } | null>(null);

  useEffect(() => {
    let t = params.get('t') || '';
    try { if (t) localStorage.setItem(KEY, t); else t = localStorage.getItem(KEY) || ''; } catch { /* storage blocked */ }
    setToken(t);
    (async () => {
      try {
        if (!localStorage.getItem('auth_token')) { setMe(null); return; }
        const r = await authFetch('/api/auth/me');
        const d = r.ok ? await r.json() : null;
        setMe(d?.email ?? null);
      } catch { setMe(null); }
    })();
  }, [params]);

  const confirm = async () => {
    setBusy(true); setErr('');
    const r = await authFetch('/api/managed/relay-link/confirm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setErr(d.error || 'Could not link the accounts. Please try again.'); return; }
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    setDone({ plan: d.plan, managedEmail: d.managedEmail });
  };

  const info = token ? peek(token) : null;
  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-white/5 p-6">
        <p className="text-xs font-semibold tracking-wide text-blue-400 uppercase mb-2">From RelayManaged</p>
        <h1 className="text-2xl font-semibold text-slate-100">Link your accounts</h1>
        {!token && <p className="text-sm text-slate-400 mt-3">Open this page from the "Link my Relay account" button on RelayManaged.</p>}
        {token && done && (
          <div className="mt-4">
            <div aria-hidden className="w-14 h-14 rounded-full bg-emerald-600 text-white grid place-items-center text-2xl font-bold mb-3">✓</div>
            <p className="text-slate-100 font-semibold">Linked.</p>
            <p className="text-sm text-slate-400 mt-1">Your Relay account is now linked to RelayManaged ({done.managedEmail}). Go back to RelayManaged and your status will update.</p>
            <button type="button" onClick={() => router.push('/dashboard')} className="mt-4 px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold rounded-lg">Continue to Relay</button>
          </div>
        )}
        {token && !done && me === undefined && <p className="text-sm text-slate-400 mt-3">Checking your sign-in…</p>}
        {token && !done && me === null && (
          <div className="mt-3 space-y-3">
            <p className="text-sm text-slate-400">Sign in to your Relay account to link it{info?.email ? <> to RelayManaged ({info.email})</> : ' to RelayManaged'}. The two emails do not have to match. No Relay account yet? Create one, and you will come straight back here.</p>
            <div className="flex gap-3"><Link href="/auth" className="px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold rounded-lg">Sign in</Link><Link href="/auth?mode=signup" className="px-4 py-2 border border-white/20 text-slate-200 text-sm font-semibold rounded-lg">Create a Relay account</Link></div>
          </div>
        )}
        {token && !done && me && (
          <div className="mt-3 space-y-3">
            <p className="text-sm text-slate-300">You are signed in to Relay as <b className="text-slate-100">{me}</b>.</p>
            <p className="text-sm text-slate-400">Link this Relay account to your RelayManaged account{info?.email ? <> (<b className="text-slate-200">{info.email}</b>)</> : ''}? Managed files and payouts stay on RelayManaged.</p>
            {err && <p role="alert" className="text-sm text-red-400">{err}</p>}
            <button type="button" disabled={busy} onClick={confirm} className="px-4 py-2 bg-blue-500 hover:bg-blue-400 disabled:opacity-50 text-white text-sm font-semibold rounded-lg">{busy ? 'Linking…' : 'Link these accounts'}</button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function LinkManagedClient() { return <Suspense fallback={null}><Inner /></Suspense>; }
