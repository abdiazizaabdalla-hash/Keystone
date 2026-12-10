'use client';
import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { btnCls, btnLine, inputCls, post } from './shared';

interface Doc { title: string; version: string; keyTerms: Array<[string, string]>; sections: Array<{ heading: string; paras: string[] }>; signed: { name: string; at: string } | null; current: boolean }

// The coordinator agreement signing screen: plain key terms first, the full text below, then a typed full name and one tick box.
export default function AgreementModal({ onClose, onSigned }: { onClose: () => void; onSigned: () => void }) {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [name, setName] = useState('');
  const [agree, setAgree] = useState(false);
  const [licensed, setLicensed] = useState<boolean | null>(null);
  const [lic, setLic] = useState({ state: '', number: '', broker: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    authFetch('/api/managed/agreement').then((r) => r.json()).then((d) => { if (d.error) setErr(String(d.error)); else setDoc(d); }).catch(() => setErr('Could not load the agreement.'));
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  const sign = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    const r = await post('/api/managed/agreement', { name, agree, licensed, license: licensed ? lic : undefined });
    setBusy(false);
    if (!r.ok) { setErr(String(r.data.error || 'Could not save your signature.')); return; }
    onSigned();
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="Coordinator agreement" className="fixed inset-0 z-[90] bg-slate-900/60 grid place-items-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div className="px-6 pt-5 pb-3 border-b border-[#e2e8f0]">
          <p className="text-xs font-semibold tracking-wider uppercase text-[#2563eb]">Before you receive files</p>
          <h2 className="text-lg font-bold text-slate-900">{doc?.title || 'Coordinator agreement'}</h2>
        </div>
        <div className="px-6 py-4 overflow-y-auto space-y-4 text-sm text-slate-700">
          {!doc && !err && <p>Loading…</p>}
          {doc && (<>
            <div className="rounded-xl bg-[#eef2f8] p-4">
              <p className="text-xs font-semibold text-slate-500 mb-2">KEY TERMS IN PLAIN LANGUAGE (the full agreement below controls)</p>
              <dl className="space-y-2">{doc.keyTerms.map(([k, v]) => (<div key={k}><dt className="font-semibold text-slate-900">{k}</dt><dd>{v}</dd></div>))}</dl>
            </div>
            {doc.sections.map((s) => (<section key={s.heading}><h3 className="font-semibold text-slate-900 mb-1">{s.heading}</h3>{s.paras.map((p, i) => <p key={i} className="mb-2">{p}</p>)}</section>))}
          </>)}
        </div>
        <form onSubmit={sign} className="px-6 py-4 border-t border-[#e2e8f0] space-y-3">
          <fieldset className="text-sm text-slate-700">
            <legend className="text-xs font-medium text-slate-600 mb-1">Do you hold a real estate licence? A licence is not required.</legend>
            <label className="mr-4"><input type="radio" name="licensed" className="mr-1" checked={licensed === false} onChange={() => setLicensed(false)} />No</label>
            <label><input type="radio" name="licensed" className="mr-1" checked={licensed === true} onChange={() => setLicensed(true)} />Yes</label>
          </fieldset>
          {licensed === true && (
          <div className="grid grid-cols-3 gap-2">
            <label className="text-xs font-medium text-slate-600">Licence state<input className={`${inputCls} mt-1 uppercase`} maxLength={2} value={lic.state} onChange={(e) => setLic({ ...lic, state: e.target.value })} placeholder="NY" /></label>
            <label className="text-xs font-medium text-slate-600">Licence number<input className={`${inputCls} mt-1`} value={lic.number} onChange={(e) => setLic({ ...lic, number: e.target.value })} /></label>
            <label className="text-xs font-medium text-slate-600">Sponsoring brokerage (or independent)<input className={`${inputCls} mt-1`} value={lic.broker} onChange={(e) => setLic({ ...lic, broker: e.target.value })} /></label>
          </div>
          )}
          <label className="block text-xs font-medium text-slate-600">Type your full name to sign
            <input className={`${inputCls} mt-1`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="First and last name" />
          </label>
          <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> I have read this agreement and I agree. My typed name is my electronic signature.</label>
          {err && <p role="alert" className="text-xs text-red-600">{err}</p>}
          <div className="flex gap-2 justify-end">
            <button type="button" className={btnLine} onClick={onClose}>Not now</button>
            <button disabled={busy || !doc || !agree || name.trim().length < 3 || licensed === null || (licensed && (lic.state.trim().length !== 2 || lic.number.trim().length < 3 || lic.broker.trim().length < 2))} className={btnCls}>{busy ? 'Saving…' : 'I agree and sign'}</button>
          </div>
          <p className="text-[11px] text-slate-500">We record your name, the date and time, your IP address and the agreement version, and email you a copy.</p>
        </form>
      </div>
    </div>
  );
}
