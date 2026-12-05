// Illustrative visuals for the coordinator page. All names, places and numbers are sample data.
import { Icons } from './Mockups';

const box = 'rounded-2xl border border-slate-700 bg-white shadow-sm';
const tag = (t: string) => <span className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full ${t === 'Listing' ? 'bg-amber-500/15 text-amber-300' : 'bg-blue-500/15 text-blue-300'}`}>{t}</span>;

/** How work reaches a coordinator: handoffs in, offers out, accepted files into the work queue. */
export function OpportunityFlow() {
  return (
    <div className="grid lg:grid-cols-[1fr_1fr_1.6fr_1fr] gap-4 items-start">
      <div className={`${box} p-5`}>
        <p className="text-xs text-slate-500 mb-3">1. Brokerages and agents hand off</p>
        <ul className="space-y-2 text-xs text-slate-300"><li className="flex items-center gap-2">{tag('Transaction')}<span>Contract signed</span></li><li className="flex items-center gap-2">{tag('Listing')}<span>New listing to prep</span></li><li className="flex items-center gap-2">{tag('Transaction')}<span>Buyer-side resale</span></li></ul>
      </div>
      <div className={`${box} p-5 bg-slate-950`}>
        <p className="text-xs text-slate-500 mb-3">2. We match on state, deal type and your capacity</p>
        <div className="flex items-center gap-2 text-xs text-slate-300"><span className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center">{Icons.match}</span>Offers go only to coordinators who fit</div>
      </div>
      <div className={`${box} p-5`}>
        <p className="text-xs text-slate-500 mb-3">3. Your open offers</p>
        <ul className="space-y-2.5">
          {[['Transaction', 'Austin, TX · Buyer-side · Resale', 'Closes in ~30 days'], ['Listing', 'Round Rock, TX · Listing prep', 'Goes live in ~10 days'], ['Transaction', 'Cedar Park, TX · Seller-side · New build', 'Closes in ~45 days']].map(([k, a, d]) => (
            <li key={a} className="rounded-xl border border-slate-700 p-3 flex items-center justify-between gap-3">
              <div><div className="flex items-center gap-2 mb-1">{tag(k)}</div><p className="text-xs text-slate-100">{a}</p><p className="text-[11px] text-slate-500">{d}</p></div>
              <div className="flex gap-1.5"><span className="text-[11px] px-2.5 py-1 rounded-full bg-blue-500 text-white">Accept</span><span className="text-[11px] px-2.5 py-1 rounded-full border border-slate-600 text-slate-300">Decline</span></div>
            </li>
          ))}
        </ul>
      </div>
      <div className={`${box} p-5`}>
        <p className="text-xs text-slate-500 mb-3">4. You work it in Relay</p>
        <div className="flex items-center gap-2 text-xs text-slate-300"><span className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center">{Icons.work}</span>Checklist, documents and messages on the file</div>
      </div>
    </div>
  );
}

const PHASES = [
  { title: 'Listings', sub: 'Before a contract', items: ['Listing setup and paperwork tracking', 'Collect seller documents and disclosures', 'Coordinate photos, showings and open houses', 'Keep the agent and seller updated', 'Convert to a transaction when it goes under contract'] },
  { title: 'Under contract', sub: 'Contract to closing', items: ['Build the file and key dates from the contract', 'Track earnest money, inspection, appraisal and financing deadlines', 'Request and follow up on documents', 'Coordinate with lender, title, inspectors and the other side', 'Keep milestones and messages current on the file'] },
  { title: 'Closing', sub: 'Final stretch', items: ['Confirm clear to close and outstanding items', 'Prepare closing packet and checklists', 'Send reminders to agent and client', 'Confirm closing and funding', 'Complete the file and hand it to the brokerage'] },
];

/** The full scope of the role across a deal's life. */
export function RoleLifecycle() {
  return (
    <div className="grid lg:grid-cols-3 gap-5 relative">
      {PHASES.map((p, i) => (
        <div key={p.title} className={`${box} p-6`}>
          <div className="flex items-center gap-3 mb-4"><span className="w-9 h-9 rounded-full bg-blue-500 text-white text-sm font-semibold flex items-center justify-center">{i + 1}</span><div><p className="font-display text-lg text-slate-100 leading-tight">{p.title}</p><p className="text-xs text-slate-500">{p.sub}</p></div></div>
          <ul className="space-y-2.5">{p.items.map((t) => (<li key={t} className="flex items-start gap-2 text-sm text-slate-300"><svg className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.7 5.3a1 1 0 010 1.4l-8 8a1 1 0 01-1.4 0l-4-4a1 1 0 011.4-1.4L8 12.6l7.3-7.3a1 1 0 011.4 0z" clipRule="evenodd" /></svg>{t}</li>))}</ul>
        </div>
      ))}
    </div>
  );
}

/** A month of work: existing clients plus RelayManaged files, weekly. */
export function MonthLoad() {
  const weeks = [['Wk 1', 5, 1], ['Wk 2', 6, 1], ['Wk 3', 5, 2], ['Wk 4', 6, 1]] as const;
  return (
    <div className={`${box} p-6`}>
      <div className="flex items-center justify-between mb-5"><p className="text-sm font-semibold text-slate-100">Open files this month</p><span className="text-[10px] uppercase tracking-wider text-slate-500 border border-slate-700 rounded px-1.5 py-0.5">Illustrative</span></div>
      <div className="flex items-end gap-5 h-40">
        {weeks.map(([w, own, managed]) => (
          <div key={w} className="flex-1 flex flex-col items-center justify-end h-full">
            <div className="w-full max-w-[72px] flex flex-col justify-end">
              <div className="bg-blue-500 rounded-t-md" style={{ height: managed * 18 }} />
              <div className="bg-slate-600" style={{ height: own * 18 }} />
            </div>
            <p className="text-xs text-slate-500 mt-2">{w}</p>
          </div>
        ))}
      </div>
      <div className="flex gap-5 mt-5 text-xs text-slate-400"><span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-slate-600" />Your own clients</span><span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-blue-500" />RelayManaged files</span></div>
    </div>
  );
}

/** What stays with the coordinator and what does not. */
export function Boundaries() {
  const yes = ['Administrative coordination and follow-up', 'Deadlines, documents and communication', 'Keeping agents and clients informed', 'Working inside Relay, to the brokerage’s checklist'];
  const no = ['Negotiating or advising on price or terms', 'Giving legal or licensed real estate advice', 'Replacing the brokerage’s compliance review', 'Taking on files you do not have room for'];
  return (
    <div className="grid md:grid-cols-2 gap-5">
      <div className={`${box} p-6`}><p className="text-sm font-semibold text-slate-100 mb-3">What you do</p><ul className="space-y-2.5">{yes.map((t) => <li key={t} className="flex items-start gap-2 text-sm text-slate-300"><span className="text-blue-500 mt-0.5">✓</span>{t}</li>)}</ul></div>
      <div className={`${box} p-6 bg-slate-950`}><p className="text-sm font-semibold text-slate-100 mb-3">What stays outside the role</p><ul className="space-y-2.5">{no.map((t) => <li key={t} className="flex items-start gap-2 text-sm text-slate-300"><span className="text-slate-500 mt-0.5">✕</span>{t}</li>)}</ul></div>
    </div>
  );
}
