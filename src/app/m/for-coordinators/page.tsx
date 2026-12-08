import type { Metadata } from 'next';
import Link from 'next/link';
import Page, { Hero, btnPrimary, btnGhost, card, eyebrow, h2, FinalCta, Check } from '@/components/managed-site/Page';
import { CoordinatorMockup, Icons } from '@/components/managed-site/Mockups';
import { OpportunityFlow, RoleLifecycle, MonthLoad, Boundaries } from '@/components/managed-site/CoordinatorVisuals';

export const metadata: Metadata = { title: 'Coordinators', description: 'What it is like to coordinate transactions and listings for agents through RelayManaged, and how work reaches you.' };

const PERKS = [
  [Icons.hand, 'Work comes to you', 'Transactions and listings from brokerages and agents are offered to you, so you spend less time finding clients.'],
  [Icons.team, 'You stay independent', 'Choose your availability and accept or decline each offer. Keep your own clients alongside.'],
  [Icons.work, 'One place to work', 'Checklists, documents, deadlines and messages live on the file in Relay.'],
  [Icons.tag, 'Clear pay, on closing', 'Each offer shows your payout before you accept. You are paid when the file closes, automatically, with no invoices to chase.'],
];

export default function Coordinators() {
  return (
    <Page active="/for-coordinators">
      <Hero eyebrowText="For coordinators" title="Add paid files to your week," accent="without chasing clients." body="Join the RelayManaged network. We bring you vetted transaction and listing files from agents and brokerages. You work them in one place and get paid for each one that closes.">
        <Link href="/careers" className={btnPrimary}>Apply as a coordinator</Link>
        <Link href="/coordinator-terms" className={btnGhost}>See exactly how pay works</Link>
      </Hero>
      <p className="text-center text-xs text-slate-500 -mt-6 mb-10 px-6">Now onboarding Texas coordinators. Volume depends on demand, location and your availability. It is not guaranteed.</p>

      <section className="max-w-6xl mx-auto px-6 pb-16"><CoordinatorMockup /></section>

      <section className="max-w-5xl mx-auto px-6 pb-12">
        <div className="text-center mb-8"><p className={eyebrow}>Getting started</p><h2 className={h2}>From application to your first file</h2></div>
        <ol className="grid md:grid-cols-4 gap-4">
          {[['Apply', 'A few minutes. Tell us your states, experience and capacity.'], ['We review', 'We read every application and contact you if it is a fit.'], ['Set up', 'Accept the invite, build your profile and review the coordinator agreement.'], ['Take files', 'Switch on files. Offers arrive by email and in your portal.']].map(([t, b], i) => (
            <li key={t} className={card}><span className="w-8 h-8 rounded-full bg-blue-500 text-white text-sm font-semibold flex items-center justify-center mb-3">{i + 1}</span><p className="font-semibold text-slate-100">{t}</p><p className="text-sm text-slate-400 mt-1">{b}</p></li>
          ))}
        </ol>
      </section>

      <section className="max-w-6xl mx-auto px-6 py-6">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {PERKS.map(([icon, t, b], i) => (<div key={i} className={card}><div className="w-11 h-11 rounded-xl bg-blue-500/10 flex items-center justify-center mb-4">{icon}</div><h3 className="font-semibold text-slate-100 mb-1.5">{t as string}</h3><p className="text-sm text-slate-400">{b as string}</p></div>))}
        </div>
      </section>

      <section className="bg-slate-950 border-y border-slate-700 mt-14">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="text-center mb-10"><p className={eyebrow}>How work reaches you</p><h2 className={h2}>From a handoff to your queue</h2><p className="text-slate-400 max-w-2xl mx-auto">Agents and brokerages hand off transactions and listings. We offer each one to coordinators who fit, and you choose what to take.</p></div>
          <OpportunityFlow />
        </div>
      </section>

      <section id="scope" className="max-w-6xl mx-auto px-6 py-20 scroll-mt-20">
        <div className="text-center mb-10"><p className={eyebrow}>The full scope of the role</p><h2 className={h2}>From listing prep to closing day</h2><p className="text-slate-400 max-w-2xl mx-auto">You support the agent across the life of a deal, on both transactions and listings.</p></div>
        <RoleLifecycle />
        <div className="mt-8"><Boundaries /></div>
      </section>

      <section className="bg-slate-950 border-y border-slate-700">
        <div className="max-w-6xl mx-auto px-6 py-20 grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <p className={eyebrow}>Fits around your business</p>
            <h2 className={`${h2} mb-4`}>Add files on top of the clients you already have</h2>
            <p className="text-slate-400 mb-5">Most coordinators in our network are already busy. Tell us how many additional files you can take each month, and we only offer what fits.</p>
            <ul className="space-y-2.5"><Check>Typically a few additional files a month, set by you</Check><Check>Pause or change your availability any time</Check><Check>Keep your own clients and your own business</Check></ul>
          </div>
          <MonthLoad />
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-20">
        <div className="text-center mb-8"><p className={eyebrow}>Who we are looking for</p><h2 className={h2}>Experienced, independent, reliable</h2></div>
        <div className="grid md:grid-cols-3 gap-5">
          <div className={card}><p className="text-3xl font-display text-blue-500 mb-1">Years</p><p className="text-sm text-slate-400">of hands-on transaction coordination. Tell us how many on the application.</p></div>
          <div className={card}><p className="text-3xl font-display text-blue-500 mb-1">Local</p><p className="text-sm text-slate-400">knowledge of the states and deal types you serve, and any requirements those states set.</p></div>
          <div className={card}><p className="text-3xl font-display text-blue-500 mb-1">Responsive</p><p className="text-sm text-slate-400">with agents, clients and other parties, and comfortable working in software.</p></div>
        </div>
        <div className={`${card} mt-8`}><p className="text-sm text-slate-300"><b className="text-slate-100">What to expect.</b> This is an independent contractor position. Opportunities depend on demand, location, qualifications and availability. RelayManaged does not guarantee income or transaction volume, and not every applicant is accepted. We review each application and your business website before anything else.</p></div>
      </section>

      <FinalCta title="Ready to take on more files?" body="Fill out the application. It takes a few minutes, and you can read how pay works before you apply." href="/careers" label="Apply as a coordinator" />
    </Page>
  );
}
