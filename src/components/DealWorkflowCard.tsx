'use client';

import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/authClient';
import { BUILT_IN_DEAL_TYPES, MAX_CUSTOM_DEAL_TYPES, type ChecklistRule, type DealWorkflowSettings } from '@/lib/dealWorkflow';
import { US_STATES } from '@/lib/usStates';

interface TemplateOption { id: string; name: string }
const inputCls = 'bg-slate-800/70 border border-white/10 rounded-lg px-3 py-2 text-slate-100 text-sm focus:border-blue-500 focus:outline-none';

// Settings > Workflow: the deal types a coordinator uses, and the rules that pick a checklist from the deal type and state.
export default function DealWorkflowCard() {
  const [data, setData] = useState<(DealWorkflowSettings & { rulesAllowed: boolean }) | null>(null);
  const [templates, setTemplates] = useState<TemplateOption[]>([]);
  const [newType, setNewType] = useState('');
  const [draft, setDraft] = useState<{ dealType: string; states: string; templateId: string }>({ dealType: '', states: '', templateId: 'baseline' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const [a, b] = await Promise.all([authFetch('/api/deal-workflow'), authFetch('/api/checklist-templates')]);
      if (a.ok) setData(await a.json());
      if (b.ok) setTemplates(((await b.json()) as { templates: TemplateOption[] }).templates.map((t) => ({ id: t.id, name: t.name })));
    })().catch(() => setMsg('Could not load deal types'));
  }, []);

  const save = async (next: DealWorkflowSettings) => {
    setBusy(true);
    setMsg('');
    try {
      const res = await authFetch('/api/deal-workflow', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as { error?: string }).error || 'Could not save');
      setData(json);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-6 text-sm text-slate-400">{msg || 'Loading deal types…'}</div>;

  const allTypes = [...BUILT_IN_DEAL_TYPES, ...data.customTypes];
  const nameOf = (id: string) => (id === 'baseline' ? 'Baseline' : templates.find((t) => t.id === id)?.name ?? 'Deleted checklist');
  const describe = (r: ChecklistRule) => `${r.dealType ?? 'Any deal type'}${r.states.length ? ` in ${r.states.join(', ')}` : ''} → ${nameOf(r.templateId)}`;

  const addRule = () => {
    const states = draft.states.split(/[\s,]+/).filter(Boolean);
    const known = new Set(US_STATES.map((s) => s.code));
    if (states.some((s) => !known.has(s.toUpperCase()))) return setMsg('Use two-letter state codes, like TX, CA.');
    save({ customTypes: data.customTypes, rules: [...data.rules, { dealType: draft.dealType || null, states: states.map((s) => s.toUpperCase()), templateId: draft.templateId }] });
    setDraft({ dealType: '', states: '', templateId: 'baseline' });
  };

  return (
    <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-6 space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-100">Deal types and checklist rules</h2>
        <p className="text-sm text-slate-400 mt-1">Tag each deal with a type. Rules choose the checklist for a new deal from its type and state, and email rules can be limited to some types.</p>
      </div>

      <div>
        <p className="text-sm font-semibold text-slate-200 mb-2">Your deal types</p>
        <div className="flex flex-wrap gap-1.5">
          {BUILT_IN_DEAL_TYPES.map((t) => <span key={t} className="px-2.5 py-1 rounded-lg text-xs bg-slate-700/60 text-slate-300">{t}</span>)}
          {data.customTypes.map((t) => (
            <span key={t} className="px-2.5 py-1 rounded-lg text-xs bg-blue-500/20 text-blue-200 flex items-center gap-1.5">
              {t}
              <button type="button" aria-label={`Remove ${t}`} disabled={busy} onClick={() => save({ customTypes: data.customTypes.filter((x) => x !== t), rules: data.rules })}>×</button>
            </span>
          ))}
        </div>
        {data.customTypes.length < MAX_CUSTOM_DEAL_TYPES && (
          <div className="flex gap-2 mt-3">
            <input value={newType} onChange={(e) => setNewType(e.target.value)} maxLength={40} placeholder="Add your own, for example Probate" className={`${inputCls} flex-1`} />
            <button type="button" disabled={busy || !newType.trim()} onClick={() => { save({ customTypes: [...data.customTypes, newType], rules: data.rules }); setNewType(''); }} className="px-3 py-2 text-sm border border-slate-600 hover:border-blue-500 text-slate-300 rounded-lg disabled:opacity-50">Add</button>
          </div>
        )}
      </div>

      <div>
        <p className="text-sm font-semibold text-slate-200 mb-1">Checklist rules</p>
        {!data.rulesAllowed ? (
          <p className="text-xs text-slate-400">Choosing a checklist automatically is a Pro and Team feature, the same as custom checklists. Deal types and email rules work on every plan.</p>
        ) : (
          <>
            <p className="text-xs text-slate-400 mb-2">The most specific rule wins: type and state, then type, then state, then a rule for every deal. You can still change the checklist by hand on a new deal.</p>
            {data.rules.length > 0 && (
              <ul className="space-y-2 mb-3">
                {data.rules.map((r, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 bg-slate-800/50 rounded-lg px-3 py-2 text-sm text-slate-100">
                    <span>{describe(r)}</span>
                    <button type="button" disabled={busy} onClick={() => save({ customTypes: data.customTypes, rules: data.rules.filter((_, j) => j !== i) })} className="text-xs text-red-300 hover:text-red-200">Delete</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs text-slate-400">Deal type
                <select value={draft.dealType} onChange={(e) => setDraft({ ...draft, dealType: e.target.value })} className={`${inputCls} block mt-1`}>
                  <option value="">Any</option>
                  {allTypes.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label className="text-xs text-slate-400">States
                <input value={draft.states} onChange={(e) => setDraft({ ...draft, states: e.target.value })} placeholder="Any, or TX, CA" className={`${inputCls} block mt-1 w-32`} />
              </label>
              <label className="text-xs text-slate-400">Use checklist
                <select value={draft.templateId} onChange={(e) => setDraft({ ...draft, templateId: e.target.value })} className={`${inputCls} block mt-1`}>
                  {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
              <button type="button" disabled={busy} onClick={addRule} className="px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold rounded-xl disabled:opacity-50">Add rule</button>
            </div>
          </>
        )}
      </div>
      {msg && <p className="text-xs text-red-300">{msg}</p>}
    </div>
  );
}
