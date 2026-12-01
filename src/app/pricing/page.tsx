import Link from 'next/link';
import PublicHeader from '@/components/PublicHeader';
import PublicFooter from '@/components/PublicFooter';
import DemoRequestButton from '@/components/DemoRequestButton';
import { PUBLIC_PLANS } from '@/lib/plans';
import AgentPlanCards from '@/components/marketing/AgentPlanCards';
import { BROKERAGE_TIERS, PILOT } from '@/lib/marketingPricing';
import { BROKERAGE_PRICING, dollars } from '@/lib/brokeragePricing';
import { WhoPaysIllustration } from '@/components/marketing/Illustrations';

type Cell = boolean | string;
type Row = { feature: string; cells: Cell[] };

const SHARED_ROWS: Row[] = [
  { feature: 'Unlimited transactions', cells: [true, true] },
  { feature: 'AI contract intake (creates the transaction or listing for you)', cells: [true, true] },
  { feature: 'Checklists with configurable due dates', cells: [true, true] },
  { feature: 'Document and email templates', cells: [true, true] },
  { feature: 'Listings, offers and showings', cells: [true, true] },
  { feature: 'Documents, e-signature and deal email', cells: [true, true] },
  { feature: 'Invoicing, other invoices and archive', cells: [true, true] },
  { feature: 'QuickBooks Online connection, import and export', cells: [true, true] },
  { feature: 'Custom checklist templates', cells: [false, true] },
  { feature: 'Automations (reminders and follow-ups that run for you)', cells: [false, true] },
  { feature: 'API keys, webhooks and Zapier steps', cells: [false, true] },
  { feature: 'Admin dashboard', cells: [false, true] },
];
const AGENT_ROWS: Row[] = SHARED_ROWS;
const COORDINATOR_ROWS: Row[] = [
  ...SHARED_ROWS.slice(0, 7),
  { feature: 'Agent profiles', cells: ['Up to 3', 'Unlimited'] },
  ...SHARED_ROWS.slice(7),
].map((r) => ({ ...r, cells: [...r.cells, r.feature === 'Agent profiles' ? 'Unlimited' : r.cells[1]] }));
const COORDINATOR_TEAM_ONLY: Row[] = [
  { feature: 'Team board, direct messages and shared contacts', cells: [false, false, true] },
  { feature: 'Owner status report across the team', cells: [false, false, true] },
  { feature: 'Team desk: workload, late steps and closings by coordinator', cells: [false, false, true] },
  { feature: 'Default checklist for every new file on the team', cells: [false, false, true] },
  { feature: 'Team automations (stalled files, deadlines, daily digest)', cells: [false, false, true] },
  { feature: 'Seats', cells: ['1', '1', '3 included'] },
];
const BROKERAGE_ROWS: Row[] = [
  { feature: 'Minimum seats (every agent is one seat)', cells: [String(BROKERAGE_PRICING.basic.includedAgents), String(BROKERAGE_PRICING.pro.includedAgents)] },
  { feature: 'Price per agent, per month', cells: [dollars(BROKERAGE_PRICING.basic.extraAgent), dollars(BROKERAGE_PRICING.pro.extraAgent)] },
  { feature: 'Workspace for every agent', cells: ['Agent Basic', 'Agent Pro'] },
  { feature: 'Agents get: custom checklist templates', cells: [false, true] },
  { feature: 'Agents get: automations (reminders and follow-ups)', cells: [false, true] },
  { feature: 'Agents get: admin dashboard', cells: [false, true] },
  { feature: 'Dashboard, read-only file view and compliance desk', cells: [true, true] },
  { feature: 'Six built-in office automations', cells: [true, true] },
  { feature: 'Team board and private messages', cells: [true, true] },
  { feature: 'Commission statements, and paying agents through Stripe', cells: [true, true] },
  { feature: 'Agent-by-month production export', cells: [true, true] },
  { feature: 'Required-document lists', cells: ['One for every file', 'Up to 10, by deal type'] },
  { feature: 'Trends and configurable deal-level reports', cells: [false, true] },
  { feature: 'Custom brokerage workflow builder', cells: [false, true] },
  { feature: 'Extra administrators', cells: ['One', 'Up to five, with scoped roles'] },
];

function Mark({ value }: { value: Cell }) {
  if (typeof value === 'string') return <span className="text-slate-200">{value}</span>;
  if (value) return <svg className="w-5 h-5 text-blue-400 mx-auto" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>;
  return <span className="text-slate-600">—</span>;
}

function ComparisonTable({ columns, rows }: { columns: string[]; rows: Row[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-700 mt-12">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-slate-800/80 border-b border-slate-700">
            <th className="text-left font-medium text-slate-300 px-5 py-4">Feature</th>
            {columns.map((c) => <th key={c} className="font-medium text-slate-300 px-5 py-4">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.feature} className={i % 2 === 0 ? 'bg-slate-800/30' : ''}>
              <td className="text-left text-slate-300 px-5 py-3.5 border-t border-slate-700/60">{row.feature}</td>
              {row.cells.map((c, j) => <td key={j} className="text-center px-5 py-3.5 border-t border-slate-700/60"><Mark value={c} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PricingPage() {
  const { basic, pro, extraAgent } = BROKERAGE_TIERS;
  return (
    <div className="min-h-screen bg-slate-900">
      <PublicHeader active="/pricing" />

      <section className="max-w-4xl mx-auto px-6 pt-20 pb-10 text-center">
        <p className="text-xs font-semibold tracking-wider text-blue-400 uppercase mb-4">Pricing</p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-slate-100 mb-5">One platform. Pricing that fits how you work.</h1>
        <p className="text-lg text-slate-400 max-w-2xl mx-auto mb-8">Agents run their own deals. Coordinators run deals for agents. Brokerages bring all of their agents onto one workspace. Pick the one that describes you and see only your own prices.</p>
        <nav className="flex flex-wrap items-center justify-center gap-3 text-sm">
          <a href="#agents" className="px-4 py-2 rounded-full border border-slate-700 text-slate-200 hover:border-slate-500 transition">I’m an agent</a>
          <a href="#coordinators" className="px-4 py-2 rounded-full border border-slate-700 text-slate-200 hover:border-slate-500 transition">I’m a coordinator</a>
          <a href="#brokerages" className="px-4 py-2 rounded-full border border-slate-700 text-slate-200 hover:border-slate-500 transition">I run a brokerage</a>
        </nav>
      </section>

      <section className="max-w-7xl mx-auto px-6 pb-16"><WhoPaysIllustration /></section>

      <section id="coordinators" className="max-w-6xl mx-auto px-6 py-16 border-t border-slate-700 scroll-mt-4">
        <h2 className="font-display text-3xl font-semibold text-slate-100 mb-2">TCs and teams</h2>
        <p className="text-slate-400 mb-8">Free for 14 days, no card needed. Document and email templates are included on every plan. Custom checklist templates and automations are available on Pro and Team.</p>
        <div className="grid md:grid-cols-3 gap-6">
          {PUBLIC_PLANS.map((plan) => (
            <div key={plan.id} className={`rounded-xl border p-8 flex flex-col ${plan.popular ? 'border-blue-500 bg-slate-700 ring-2 ring-blue-500/20' : 'border-slate-700 bg-slate-800/60'}`}>
              <h3 className="font-display text-2xl font-semibold text-slate-100 mb-2">{plan.name}</h3>
              <p className="text-sm text-slate-400 mb-6 min-h-[2.5rem]">{plan.description}</p>
              <p className="mb-6"><span className="text-4xl font-display font-semibold text-slate-100">{plan.price}</span><span className="text-slate-400 ml-1">{plan.period}</span></p>
              <Link href={`/auth?mode=signup&plan=${plan.id}`} className={`block text-center py-3 rounded-lg font-semibold transition mb-8 ${plan.popular ? 'bg-blue-500 hover:bg-blue-400 text-white' : 'border border-slate-600 text-slate-200 hover:border-slate-500'}`}>
                {plan.id === 'starter' ? 'Start free' : `Start ${plan.name}`}
              </Link>
              <ul className="space-y-3">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm text-slate-300">
                    <svg className="w-4 h-4 text-blue-400 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="text-center text-sm text-slate-500 mt-8">
          Team is $89 a month with three seats, then $30 a month for each extra seat. <Link href="/for-tcs#teams" className="text-blue-400 hover:text-blue-300">How teams work →</Link>
        </p>

        <ComparisonTable columns={['Starter', 'Pro', 'Team']} rows={[...COORDINATOR_ROWS, ...COORDINATOR_TEAM_ONLY]} />
      </section>

      <section id="agents" className="max-w-6xl mx-auto px-6 py-16 border-t border-slate-700 scroll-mt-4">
        <h2 className="font-display text-3xl font-semibold text-slate-100 mb-2">Agents</h2>
        <p className="text-slate-400 mb-8 max-w-2xl">Free for 14 days, no card needed. Document and email templates are included on every plan. Custom checklist templates and automations are on Pro. If your brokerage uses Relay, ask them to invite you.</p>
        <AgentPlanCards />
        <ComparisonTable columns={['Starter', 'Pro']} rows={AGENT_ROWS} />
      </section>

      <section id="brokerages" className="max-w-6xl mx-auto px-6 py-16 border-t border-slate-700 scroll-mt-4">
        <h2 className="font-display text-3xl font-semibold text-slate-100 mb-2">Brokerages</h2>
        <p className="text-slate-400 mb-8 max-w-2xl">Every agent gets a workspace paid for by the brokerage: Agent Basic on Brokerage Basic, a full Agent Pro account on Brokerage Pro. Brokerage Pro is $25 per agent a month, with a 10-agent minimum, where an Agent Pro account bought on its own is $39. Your agents pay nothing. {PILOT}</p>
        <div className="grid md:grid-cols-2 gap-6">
          {[basic, pro].map((t, i) => (
            <div key={t.name} className={`rounded-xl border p-8 ${i === 1 ? 'border-blue-500 bg-slate-700 ring-2 ring-blue-500/20' : 'border-slate-700 bg-slate-800/60'}`}>
              <h3 className="font-display text-2xl font-semibold text-slate-100 mb-1">{t.name}</h3>
              <p className="mb-1"><span className="text-4xl font-display font-semibold text-slate-100">{t.price}</span><span className="text-slate-400 ml-1">{t.period}</span></p>
              <p className="text-sm text-slate-300 mb-4">{i === 0 ? extraAgent.basic : extraAgent.pro} per agent a month. Minimum {t.agents} agents.</p>
              <p className="text-sm text-slate-400">{t.blurb}</p>
            </div>
          ))}
        </div>
        <ComparisonTable columns={['Brokerage Basic', 'Brokerage Pro']} rows={BROKERAGE_ROWS} />
        <p className="mt-6 text-sm text-slate-500"><Link href="/for-brokerages#plans" className="text-blue-400 hover:text-blue-300">See what each brokerage plan includes →</Link></p>
      </section>

      <section className="max-w-4xl mx-auto px-6 py-16 border-t border-slate-700">
        <h2 className="font-display text-2xl font-semibold text-slate-100 mb-4">How getting paid works</h2>
        <p className="text-slate-400 mb-3">There are two separate money flows in Relay, and they work the same way for agents, coordinators and brokerages:</p>
        <ul className="space-y-3 text-sm text-slate-300 mb-4">
          <li className="flex items-start gap-2.5"><span className="w-1.5 h-1.5 rounded-full bg-blue-400 mt-2 flex-shrink-0" />You pay Relay for your plan, the one you picked above. That is the only thing Relay charges you for.</li>
          <li className="flex items-start gap-2.5"><span className="w-1.5 h-1.5 rounded-full bg-blue-400 mt-2 flex-shrink-0" />Money between the people on a deal is theirs. Coordinators invoice agents, agents can invoice for other work, and brokerages issue commission statements to their agents.</li>
        </ul>
        <p className="text-slate-400">Take payments through your own connected Stripe account, or record payments received another way, such as Zelle or a check. Relay charges no platform fee on invoice payments. Standard Stripe processing fees apply, and the money goes straight to your own Stripe account.</p>
      </section>

      <section className="max-w-4xl mx-auto px-6 py-20 border-t border-slate-700 text-center">
        <h2 className="font-display text-3xl font-semibold text-slate-100 mb-4">Get started with Relay</h2>
        <p className="text-slate-400 mb-8">Coordinators and agents start with a free trial. Brokerages start with a pilot.</p>
        <div className="flex items-center justify-center gap-4 flex-wrap">
          <Link href="/auth?mode=signup&plan=starter" className="px-6 py-3 bg-blue-500 hover:bg-blue-400 text-white font-semibold rounded-lg transition">Start free as a coordinator</Link>
          <DemoRequestButton className="px-6 py-3 border border-slate-600 text-slate-200 hover:border-slate-500 font-semibold rounded-lg transition" label="Request a demo" />
          <Link href="/faq" className="px-6 py-3 text-slate-300 hover:text-slate-100 font-semibold transition">Read the FAQ</Link>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
