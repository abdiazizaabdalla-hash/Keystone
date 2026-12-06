'use client';
import { useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { isManagedBrand } from '@/lib/brand';
import { isFeatureOnClient } from '@/lib/features';
import { sendDetails, type SendInput } from '@/lib/managed/autoSend';
import { inputCls } from './shared';

// On RelayManaged, starting a file also SENDS it: one checkbox (on by default) on the start screens, and the file goes to a coordinator
// the moment it is created. Everything the send needs comes from what the AI read in the contract or listing agreement; the person is
// asked only for what could not be read (usually nothing).

export interface AutoSendState { on: boolean; setOn: (v: boolean) => void; city: string; setCity: (v: string) => void; state: string; setState: (v: string) => void; date: string; setDate: (v: string) => void }

export function useAutoSend(): AutoSendState {
  const [on, setOn] = useState(true);
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [date, setDate] = useState('');
  return { on, setOn, city, setCity, state, setState, date, setDate };
}

export const autoSendAvailable = () => isManagedBrand && isFeatureOnClient('managed_handoff');

function resolve(a: AutoSendState, input: SendInput, kind: 'transaction' | 'listing') {
  return sendDetails({ ...input, kind, city: a.city || input.city, state: a.state || input.state, keyDate: a.date || input.keyDate });
}

export function AutoSendBox({ auto, input, kind }: { auto: AutoSendState; input: SendInput; kind: 'transaction' | 'listing' }) {
  if (!autoSendAvailable()) return null;
  const r = resolve(auto, input, kind);
  return (
    <div className="rounded-xl border-2 border-[#2563eb] bg-white p-4">
      <label className="flex items-start gap-3 cursor-pointer">
        <input type="checkbox" checked={auto.on} onChange={(e) => auto.setOn(e.target.checked)} className="mt-1 h-4 w-4 accent-[#2563eb]" />
        <span>
          <span className="block text-sm font-semibold text-slate-100">Send to a RelayManaged coordinator as soon as I create this</span>
          <span className="block text-xs text-slate-400 mt-0.5">City, deal type and {kind === 'listing' ? 'list' : 'closing'} date come from what Relay reads in your {kind === 'listing' ? 'listing agreement' : 'purchase contract'}. A vetted coordinator accepts, usually within hours, and joins the file. Billed at closing.</span>
        </span>
      </label>
      {auto.on && r.details && <p className="mt-3 text-xs text-emerald-600 font-semibold">Ready: {r.details.dealType}{r.details.side ? ` · ${r.details.side}` : ''} · {r.details.city}, {r.details.state} · {kind === 'listing' ? 'list' : 'closing'} {r.details.keyDate}</p>}
      {auto.on && !r.details && (
        <div className="mt-3 grid sm:grid-cols-3 gap-3">
          {r.missing.includes('city') && <label className="text-xs text-slate-400">City<input className={inputCls} value={auto.city} onChange={(e) => auto.setCity(e.target.value)} /></label>}
          {r.missing.includes('state') && <label className="text-xs text-slate-400">State<input className={inputCls} maxLength={2} value={auto.state} onChange={(e) => auto.setState(e.target.value.toUpperCase())} /></label>}
          {r.missing.includes('keyDate') && <label className="text-xs text-slate-400">{kind === 'listing' ? 'List date' : 'Closing date'}<input type="date" className={inputCls} value={auto.date} onChange={(e) => auto.setDate(e.target.value)} /></label>}
        </div>
      )}
    </div>
  );
}

/** Sends the file just created. Never throws; the file already exists, and the card at the top of it offers a retry if this fails. */
export async function runAutoSend(auto: AutoSendState, input: SendInput, kind: 'transaction' | 'listing', fileId: string): Promise<{ sent: boolean; note?: string }> {
  if (!autoSendAvailable() || !auto.on) return { sent: false };
  const r = resolve(auto, input, kind);
  if (!r.details) return { sent: false, note: 'Created. Add the missing details at the top of the file to send it to a coordinator.' };
  try {
    const res = await authFetch('/api/managed/handoff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, fileId, ...r.details }) });
    if (!res.ok) { const d = await res.json().catch(() => ({})); return { sent: false, note: String(d.error || 'Created, but it could not be sent yet. Use the send button at the top of the file.') }; }
    return { sent: true };
  } catch { return { sent: false, note: 'Created, but it could not be sent yet. Use the send button at the top of the file.' }; }
}
