'use client';
import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { btnCls, btnLine, cardCls, inputCls, post } from './shared';

interface Link { id: string; status: string; email: string; name: string; invitedAt: string; joinedAt: string | null }
interface Data { isBrokerOwner: boolean; roster: Link[] | null; current: { id: string; ownerName: string } | null; invites: { id: string; ownerName: string }[] }

// Brokerages invite their agents here; agents accept an invitation or see the brokerage covering their files.
export default function Roster() {
  const [d, setD] = useState<Data | null>(null);
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await authFetch('/api/managed/roster');
    if (r.ok) setD(await r.json());
  }, []);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);
  const act = async (id: string, action: string, text: string) => {
    setBusy(true); setMsg(null);
    const res = await authFetch(`/api/managed/roster/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
    const data = await res.json().catch(() => ({}));
    setMsg(res.ok ? { ok: true, text } : { ok: false, text: String(data.error || 'Could not do that.') });
    setBusy(false); load();
  };
  const invite = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    const r = await post('/api/managed/roster', { email });
    setMsg(r.ok ? { ok: true, text: r.data.delivery === 'failed' ? 'Invitation saved, but the email could not be sent. Ask them to sign up with that address.' : 'Invitation sent.' } : { ok: false, text: String(r.data.error || 'Could not invite.') });
    if (r.ok) setEmail('');
    setBusy(false); load();
  };
  if (!d) return <p className="p-6 text-sm text-slate-400">Loading…</p>;
  return (
    <div className="max-w-3xl space-y-4">
      <header>
        <h1 className="text-2xl font-bold text-slate-100">Roster</h1>
        <p className="text-sm text-slate-400">{d.isBrokerOwner ? 'The agents whose files your brokerage covers. When one of them hands a file off and it closes, the fee is billed to you.' : 'Your brokerage, if you are on one.'}</p>
      </header>
      {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.text}</p>}

      {d.invites.map((i) => (
        <section key={i.id} className={`${cardCls} flex flex-wrap items-center justify-between gap-3`}>
          <p className="text-sm text-slate-300"><b className="text-slate-100">{i.ownerName}</b> invited you to their roster. If you accept, they cover the fee on the files you hand off.</p>
          <div className="flex gap-2"><button disabled={busy} className={btnCls} onClick={() => act(i.id, 'accept', 'You joined the roster.')}>Accept</button><button disabled={busy} className={btnLine} onClick={() => act(i.id, 'decline', 'Invitation declined.')}>Decline</button></div>
        </section>
      ))}
      {d.current && (
        <section className={`${cardCls} flex flex-wrap items-center justify-between gap-3`}>
          <p className="text-sm text-slate-300">You are on <b className="text-slate-100">{d.current.ownerName}</b>’s roster. Your hand-offs are billed to them.</p>
          <button disabled={busy} className={btnLine} onClick={() => act(d.current!.id, 'leave', 'You left the roster.')}>Leave roster</button>
        </section>
      )}
      {!d.current && d.invites.length === 0 && !d.isBrokerOwner && <p className={`${cardCls} text-sm text-slate-400`}>You are not on a brokerage roster. You pay for your own files. A brokerage can invite you by email.</p>}

      {d.isBrokerOwner && (
        <>
          <form onSubmit={invite} className={`${cardCls} flex flex-wrap items-end gap-3`}>
            <label className="text-xs text-slate-400 flex-1 min-w-56">Invite an agent by email<input required type="email" className={inputCls} placeholder="agent@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <button disabled={busy} className={btnCls}>Send invitation</button>
          </form>
          <section className={cardCls}>
            <h2 className="text-sm font-semibold text-slate-100 mb-2">{d.roster?.length ?? 0} on your roster</h2>
            {!d.roster?.length ? <p className="text-sm text-slate-400">No one yet. Invite your agents above.</p> : (
              <ul className="divide-y divide-[#e2e8f0]">
                {d.roster.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="text-sm text-slate-200">{l.name}{l.name !== l.email && <span className="text-xs text-slate-400"> · {l.email}</span>}</span>
                    <span className="flex items-center gap-3"><span className="text-xs text-slate-400">{l.status === 'pending' ? 'Invited' : 'Active'}</span><button disabled={busy} className="text-xs text-red-600 hover:underline" onClick={() => act(l.id, 'remove', l.status === 'pending' ? 'Invitation cancelled.' : 'Agent removed from your roster.')}>{l.status === 'pending' ? 'Cancel' : 'Remove'}</button></span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
