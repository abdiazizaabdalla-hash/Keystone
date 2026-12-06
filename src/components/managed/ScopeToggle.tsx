'use client';
import type { Scope } from '@/lib/useManagedScope';

export default function ScopeToggle({ mode, onChange }: { mode: Scope; onChange: (m: Scope) => void }) {
  return (
    <div role="group" aria-label="Which files to show" className="inline-flex rounded-lg border border-[#94a3b8] bg-white p-0.5 text-sm font-semibold">
      {([['managed', 'Managed files'], ['all', 'All my Relay deals']] as const).map(([id, label]) => (
        <button key={id} type="button" aria-pressed={mode === id} onClick={() => onChange(id)} className={`px-3 py-1.5 rounded-md transition ${mode === id ? '!bg-[#2563eb] !text-white !border-transparent' : '!bg-white !text-[#334155] !border-transparent hover:!bg-[#eef2f8]'}`}>{label}</button>
      ))}
    </div>
  );
}
