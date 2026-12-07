'use client';
import { useEffect, useRef, useState } from 'react';
import { formatPhoneInput } from '@/lib/formatPhone';
import { ALL_TYPES, US_STATES, CONSULT_FIELDS, CONSULT_ROLES, COORD_FIELDS, type FieldDef, type LeadKind } from '@/lib/managed-site/leads';

const input = 'w-full rounded-lg border border-slate-700 bg-white px-3 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400';

interface Opt { value: string; label: string; short?: string }
function MultiPicker({ name, id, options, placeholder, searchable, allValue, noun }: { name: string; id: string; options: Opt[]; placeholder: string; searchable?: boolean; allValue?: string; noun: string }) {
  const [sel, setSel] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, []);
  const toggle = (v: string) => setSel((cur) => {
    if (allValue && v === allValue) return cur.includes(allValue) ? [] : [allValue];
    const rest = cur.filter((x) => x !== allValue);
    return rest.includes(v) ? rest.filter((x) => x !== v) : [...rest, v];
  });
  const needle = q.trim().toLowerCase();
  const shown = needle ? options.filter((o) => o.label.toLowerCase().includes(needle) || (o.short ?? '').toLowerCase().startsWith(needle)) : options;
  const ordered = options.map((o) => o.value).filter((v) => sel.includes(v));
  const chip = (v: string) => options.find((o) => o.value === v)?.short ?? v;
  return (
    <div ref={box} className="relative">
      <input type="hidden" name={name} value={ordered.join(', ')} />
      <button type="button" id={id} aria-haspopup="listbox" aria-expanded={open} onClick={() => { setOpen((o) => !o); setQ(''); }} className={`${input} text-left flex items-center justify-between gap-2 min-h-[2.75rem]`}>
        <span className={`flex flex-wrap gap-1 ${ordered.length ? '' : 'text-slate-500'}`}>
          {ordered.length ? ordered.map((v) => <span key={v} className="rounded-md bg-blue-500/20 text-blue-200 px-1.5 py-0.5 text-xs font-semibold">{chip(v)}</span>) : placeholder}
        </span>
        <span aria-hidden="true" className="text-slate-400 text-xs">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="absolute z-20 mt-1 w-full rounded-lg border border-slate-600 bg-slate-900 shadow-xl">
          <div className="flex justify-between px-3 py-2 border-b border-slate-700 text-xs">
            {!allValue ? <button type="button" className="text-blue-300 hover:underline" onClick={() => setSel(options.map((o) => o.value))}>Select all</button> : <span />}
            <span className="text-slate-400">{ordered.length} selected</span>
            <button type="button" className="text-blue-300 hover:underline" onClick={() => setSel([])}>Clear</button>
          </div>
          {searchable && <div className="p-2 border-b border-slate-700"><input type="text" autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} placeholder={`Search ${noun}`} aria-label={`Search ${noun}`} className="w-full rounded-md border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-400" /></div>}
          <ul role="listbox" aria-multiselectable="true" className="max-h-64 overflow-y-auto p-1">
            {shown.length === 0 && <li className="px-2 py-3 text-sm text-slate-400">Nothing matches “{q}”.</li>}
            {shown.map((o) => (
              <li key={o.value} role="option" aria-selected={sel.includes(o.value)}>
                <label className="flex items-center gap-2 rounded px-2 py-1.5 text-sm text-slate-200 hover:bg-white/5 cursor-pointer">
                  <input type="checkbox" checked={sel.includes(o.value)} onChange={() => toggle(o.value)} className="accent-blue-500" />{o.label}{o.short && <span className="text-slate-500">{o.short}</span>}
                </label>
              </li>
            ))}
          </ul>
          <div className="border-t border-slate-700 p-2 text-right"><button type="button" onClick={() => setOpen(false)} className="text-xs font-semibold text-blue-300 hover:underline">Done</button></div>
        </div>
      )}
    </div>
  );
}
const STATE_OPTS: Opt[] = US_STATES.map((s) => ({ value: s.code, label: s.name, short: s.code }));

function Field({ f, error }: { f: FieldDef; error?: string }) {
  const id = `f-${f.name}`;
  return (
    <div className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
      <label htmlFor={id} className="block text-xs font-medium text-slate-300 mb-1.5">{f.label}{f.required && <span className="text-blue-400"> *</span>}</label>
      {f.type === 'states' ? <MultiPicker name={f.name} id={id} options={STATE_OPTS} placeholder="Select states" searchable noun="states" />
        : f.type === 'multi' ? <MultiPicker name={f.name} id={id} options={f.options!.map((o) => ({ value: o, label: o }))} placeholder="Select types" allValue={ALL_TYPES} noun="types" />
        : f.type === 'textarea' ? <textarea id={id} name={f.name} rows={4} className={input} placeholder={f.placeholder} />
        : f.type === 'select' ? (<select id={id} name={f.name} defaultValue="" className={input}><option value="" disabled>Select</option>{f.options!.map((o) => <option key={o}>{o}</option>)}</select>)
        : f.type === 'tel' ? <input id={id} name={f.name} type="tel" inputMode="tel" autoComplete="tel" maxLength={40} className={input} placeholder="(555) 123-4567" onChange={(e) => { e.currentTarget.value = formatPhoneInput(e.currentTarget.value); }} />
        : <input id={id} name={f.name} type={f.type === 'url' ? 'text' : (f.type ?? 'text')} inputMode={f.type === 'url' ? 'url' : undefined} min={f.type === 'number' ? 0 : undefined} max={f.type === 'number' ? (f.max ?? 60) : undefined} className={input} placeholder={f.placeholder} />}
      {error && <p className="text-xs text-red-400 mt-1">{error}</p>}
    </div>
  );
}

export default function LeadForm({ kind, defaultRole }: { kind: LeadKind; defaultRole?: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState('');
  const [role, setRole] = useState(defaultRole && CONSULT_ROLES.some((r) => r.value === defaultRole) ? defaultRole : '');
  const fields = kind === 'coordinator' ? COORD_FIELDS : CONSULT_FIELDS;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFailure('');
    const fd = new FormData(e.currentTarget);
    const data: Record<string, unknown> = Object.fromEntries(fd.entries());
    if (kind === 'consultation') data.role = role;
    setState('sending');
    try {
      const res = await fetch('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, data }) });
      const body = await res.json().catch(() => ({}));
      if (res.status === 422) { setErrors(body.errors ?? {}); setState('idle'); return; }
      if (!res.ok) throw new Error(body.error || 'Something went wrong');
      setErrors({});
      setState('done');
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'Something went wrong');
      setState('idle');
    }
  }

  if (state === 'done') {
    return (
      <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 p-8 text-center" role="status">
        <h3 className="font-display text-xl font-semibold text-slate-100 mb-2">{kind === 'coordinator' ? 'Application received' : 'Request received'}</h3>
        <p className="text-slate-300 text-sm max-w-md mx-auto">{kind === 'coordinator' ? 'Thanks for applying. We review every application and will be in touch if there is a fit.' : 'Thanks. We will reach out to set up a consultation.'}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="rounded-2xl border border-slate-700 bg-slate-800/40 p-6 sm:p-8">
      {kind === 'consultation' && (
        <fieldset className="mb-6">
          <legend className="text-xs font-medium text-slate-300 mb-2">I am <span className="text-blue-400">*</span></legend>
          <div className="grid sm:grid-cols-2 gap-2">
            {CONSULT_ROLES.map((r) => (
              <label key={r.value} className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm cursor-pointer transition ${role === r.value ? 'border-blue-400 bg-blue-500/10 text-slate-100' : 'border-slate-700 text-slate-300 hover:border-slate-500'}`}>
                <input type="radio" name="role" value={r.value} checked={role === r.value} onChange={() => setRole(r.value)} className="accent-blue-500" />{r.label}
              </label>
            ))}
          </div>
          {errors.role && <p className="text-xs text-red-400 mt-1">{errors.role}</p>}
        </fieldset>
      )}
      <input type="text" name="company_url" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <div className="grid sm:grid-cols-2 gap-4">{fields.map((f) => <Field key={f.name} f={f} error={errors[f.name]} />)}</div>
      {failure && <p className="text-sm text-red-400 mt-4" role="alert">{failure}</p>}
      <button type="submit" disabled={state === 'sending'} className="mt-6 w-full sm:w-auto px-6 py-3 bg-blue-500 hover:bg-blue-400 text-white font-semibold rounded-lg">
        {state === 'sending' ? 'Sending…' : kind === 'coordinator' ? 'Submit Application' : 'Request a Consultation'}
      </button>
      <p className="text-xs text-slate-500 mt-3">{kind === 'coordinator' ? 'Opportunities depend on demand, location, qualifications and availability. Not every applicant is accepted.' : 'No pricing is shown on this site. We quote after a consultation.'}</p>
    </form>
  );
}
