// Illustrative interface previews. All names, addresses and numbers are sample data.
const frame = 'rounded-2xl border border-slate-700 bg-white overflow-hidden shadow-[0_24px_60px_-24px_rgba(15,27,61,0.18)]';

function Chrome({ title }: { title: string }) {
  return (
    <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-800 bg-slate-900/80">
      <span className="w-2.5 h-2.5 rounded-full bg-slate-700" /><span className="w-2.5 h-2.5 rounded-full bg-slate-700" /><span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
      <span className="ml-3 text-xs text-slate-500">{title}</span>
      <span className="ml-auto text-[10px] uppercase tracking-wider text-slate-500 border border-slate-700 rounded px-1.5 py-0.5">Illustrative data</span>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'warn' }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className={`text-xl font-semibold ${tone === 'warn' ? 'text-amber-300' : 'text-slate-100'}`}>{value}</p>
    </div>
  );
}

const PILL: Record<string, string> = {
  Submitted: 'bg-slate-700/60 text-slate-300',
  Assigned: 'bg-blue-500/15 text-blue-300',
  'In progress': 'bg-cyan-500/15 text-cyan-300',
  'Closing soon': 'bg-emerald-500/15 text-emerald-300',
  'Needs attention': 'bg-amber-500/15 text-amber-300',
  'Self-managed': 'bg-slate-700/60 text-slate-300',
};
const Pill = ({ s }: { s: string }) => <span className={`text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap ${PILL[s] ?? PILL.Submitted}`}>{s}</span>;

export function BrokerageMockup() {
  const rows = [
    ['412 Maple Ave', 'J. Rivera', 'Managed · T. Okafor', 'In progress'],
    ['88 Harbor Ln', 'S. Patel', 'Self-managed', 'Self-managed'],
    ['2210 Oak Ridge Dr', 'M. Chen', 'Managed · D. Alvarez', 'Needs attention'],
    ['15 Willow Ct', 'A. Brooks', 'Managed · T. Okafor', 'Closing soon'],
    ['901 Cedar St', 'L. Nguyen', 'Awaiting match', 'Submitted'],
  ];
  return (
    <div className={frame}>
      <Chrome title="Brokerage oversight" />
      <div className="p-4 sm:p-5">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
          <Stat label="Agents" value="38" /><Stat label="Open transactions" value="142" /><Stat label="Need attention" value="18" tone="warn" /><Stat label="Docs to review" value="13" /><Stat label="Closings (7 days)" value="9" />
        </div>
        <div className="rounded-xl border border-slate-800 overflow-x-auto">
          <table className="w-full text-xs min-w-[520px]">
            <thead className="text-slate-500 text-left"><tr><th className="p-3 font-medium">Property</th><th className="p-3 font-medium">Agent</th><th className="p-3 font-medium">Coordination</th><th className="p-3 font-medium">Status</th></tr></thead>
            <tbody className="divide-y divide-slate-800">
              {rows.map((r) => (<tr key={r[0]} className="text-slate-300"><td className="p-3 text-slate-100">{r[0]}</td><td className="p-3">{r[1]}</td><td className="p-3">{r[2]}</td><td className="p-3"><Pill s={r[3]} /></td></tr>))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function CoordinatorMockup() {
  const assigned = [['412 Maple Ave', 'Inspection response due Dec 9', 'In progress'], ['15 Willow Ct', 'Closing Dec 14', 'Closing soon'], ['77 Birch Way', 'Title ordered', 'Assigned']];
  const open = [['Austin, TX · Buyer-side · Resale', 'Closes in ~30 days'], ['Round Rock, TX · Listing · New build', 'Closes in ~45 days']];
  return (
    <div className={frame}>
      <Chrome title="Coordinator dashboard" />
      <div className="p-4 sm:p-5 grid sm:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between mb-3"><p className="text-xs text-slate-500">Assigned to you</p><p className="text-xs text-slate-400">3 of 3 capacity this month</p></div>
          <ul className="space-y-3">{assigned.map(([a, d, s]) => (<li key={a} className="flex items-center justify-between gap-2"><div><p className="text-sm text-slate-100">{a}</p><p className="text-xs text-slate-500">{d}</p></div><Pill s={s} /></li>))}</ul>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <p className="text-xs text-slate-500 mb-3">Available opportunities</p>
          <ul className="space-y-3">{open.map(([a, d]) => (<li key={a} className="rounded-lg border border-slate-800 p-3"><p className="text-sm text-slate-100">{a}</p><p className="text-xs text-slate-500 mb-2">{d}</p><div className="flex gap-2"><span className="text-xs px-2.5 py-1 rounded bg-blue-500 text-white">Accept</span><span className="text-xs px-2.5 py-1 rounded border border-slate-700 text-slate-300">Decline</span></div></li>))}</ul>
        </div>
      </div>
    </div>
  );
}

export function StatusFlow() {
  const steps = ['Submitted', 'Assigned', 'In progress', 'Closing'];
  return (
    <div className="rounded-2xl border border-slate-700 bg-slate-800/40 p-6">
      <p className="text-xs text-slate-500 mb-4">Example: 412 Maple Ave <span className="text-slate-600">(illustrative)</span></p>
      <div className="grid grid-cols-4 gap-2">
        {steps.map((s, i) => (
          <div key={s}>
            <div className={`h-1.5 rounded-full ${i < 3 ? 'bg-blue-400' : 'bg-slate-700'}`} />
            <p className={`mt-2 text-xs ${i < 3 ? 'text-slate-200' : 'text-slate-500'}`}>{s}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const AVATAR = 'w-10 h-10 rounded-full bg-blue-500/20 text-blue-300 text-sm font-semibold flex items-center justify-center flex-shrink-0';

/** Hero visual: an agent's file being handed to a matched coordinator. */
export function HandoffVisual() {
  return (
    <div className="relative">
      <div className="absolute -inset-6 bg-blue-500/10 blur-3xl rounded-full" aria-hidden="true" />
      <div className={`${frame} relative`}>
        <Chrome title="Hand to a coordinator" />
        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <p className="text-[11px] text-slate-500 mb-1">New file · J. Rivera</p>
            <p className="text-slate-100 font-medium">412 Maple Ave, Austin TX</p>
            <p className="text-xs text-slate-400 mt-1">Buyer-side · Resale · Closes Jan 16</p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500"><span className="flex-1 h-px bg-slate-800" />Matched on state, deal type and availability<span className="flex-1 h-px bg-slate-800" /></div>
          <div className="rounded-xl border border-blue-500/40 bg-blue-500/10 p-4 flex items-center gap-3">
            <span className={AVATAR}>TO</span>
            <div className="flex-1 min-w-0"><p className="text-sm text-slate-100">You’ve been matched with T. Okafor</p><p className="text-xs text-slate-400">Independent TC · TX, OK · Resale, New build</p></div>
            <Pill s="Assigned" />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {['Submitted', 'Assigned', 'In progress', 'Closing'].map((s, i) => (<div key={s}><div className={`h-1.5 rounded-full ${i < 2 ? 'bg-blue-400' : 'bg-slate-700'}`} /><p className={`mt-1.5 text-[11px] ${i < 2 ? 'text-slate-200' : 'text-slate-500'}`}>{s}</p></div>))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** "Your bench": coordinators who are vetted and ready. Sample profiles. */
export function BenchVisual() {
  const tcs = [
    ['TO', 'T. Okafor', 'TX, OK', 'Resale · New build', 'Available'],
    ['DA', 'D. Alvarez', 'TX, NM', 'Resale · Listings', 'Available'],
    ['KB', 'K. Bennett', 'FL, GA', 'Resale · Commercial', 'Limited'],
  ];
  return (
    <div className="grid sm:grid-cols-3 gap-4">
      {tcs.map(([i, n, st, ty, av]) => (
        <div key={n} className="rounded-2xl border border-slate-700 bg-slate-800/40 p-5">
          <div className="flex items-center gap-3 mb-4"><span className={AVATAR}>{i}</span><div><p className="text-slate-100 text-sm font-medium">{n}</p><p className="text-xs text-slate-500">Independent coordinator</p></div></div>
          <dl className="text-xs space-y-2">
            <div className="flex justify-between"><dt className="text-slate-500">States</dt><dd className="text-slate-300">{st}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Handles</dt><dd className="text-slate-300 text-right">{ty}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">This month</dt><dd className={av === 'Available' ? 'text-emerald-300' : 'text-amber-300'}>{av}</dd></div>
          </dl>
        </div>
      ))}
      <p className="sm:col-span-3 text-xs text-slate-500 text-center">Sample profiles for illustration. Coverage depends on location, deal type and demand.</p>
    </div>
  );
}

const ICON = 'w-6 h-6 text-blue-400';
export const Icons = {
  hand: <svg className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v10m0 0l-4-4m4 4l4-4M5 19h14" /></svg>,
  match: <svg className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><circle cx="9" cy="9" r="3.5" /><circle cx="16" cy="15" r="3.5" /><path strokeLinecap="round" d="M11.5 11.5l2 2" /></svg>,
  work: <svg className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4M5 5h14v14H5z" /></svg>,
  key: <svg className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 11l9-7 9 7v9H3zM9 20v-6h6v6" /></svg>,
  eye: <svg className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>,
  team: <svg className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.4" /><path strokeLinecap="round" d="M3 19c0-3.3 2.7-5 6-5s6 1.7 6 5M15 14.5c3 0 6 1 6 4.5" /></svg>,
  tag: <svg className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="8.5" r="1" /></svg>,
};
