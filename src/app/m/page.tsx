import type { Metadata } from 'next';
import Link from 'next/link';
import Page, { Hero, btnPrimary, btnGhost, card, eyebrow, h2, FinalCta } from '@/components/managed-site/Page';
import { CoordinatorMockup, Icons } from '@/components/managed-site/Mockups';
import { OpportunityFlow } from '@/components/managed-site/CoordinatorVisuals';

export const metadata: Metadata = {
  title: { absolute: 'RelayManaged: steady transaction work for independent coordinators' },
  description: 'RelayManaged sends transactions and listings from brokerages and agents to vetted independent coordinators. Apply to join the network.',
};

const SUPPORT = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'relaytransactions@gmail.com';

const PERKS = [
  [Icons.hand, 'Work comes to you', 'Transactions and listings from brokerages and agents are offered to you, so you spend less time finding clients.'],
  [Icons.team, 'You stay independent', 'Choose your availability and accept or decline each offer. Keep your own clients alongside.'],
  [Icons.work, 'One place to work', 'Checklists, documents, e-signatures, deadlines and messages live on the file in Relay.'],
  [Icons.tag, 'Know the terms first', 'Each offer shows the file details before you accept, and pay terms are set out before you start.'],
];

export default function Home() {
  return (
    <Page active="/">
      <Hero eyebrowText="Now recruiting coordinators" title="Steady transaction and listing work," accent="sent to you." body="RelayManaged hands files from brokerages and agents to vetted independent coordinators. You accept the files you want, work them inside Relay, and are paid per file.">
        <Link href="/careers" className={btnPrimary}>Apply as a coordinator</Link>
        <Link href="/for-coordinators" className={btnGhost}>See the full role</Link>
      </Hero>
      <p className="text-center text-xs text-slate-500 -mt-6 mb-10 px-6">Volume depends on demand, location and your availability. It is not guaranteed.</p>

      <section className="max-w-6xl mx-auto px-6 pb-16"><CoordinatorMockup /></section>

      <section className="max-w-6xl mx-auto px-6 py-6">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {PERKS.map(([icon, t, b], i) => (<div key={i} className={card}><div className="w-11 h-11 rounded-xl bg-blue-500/10 flex items-center justify-center mb-4">{icon}</div><h3 className="font-semibold text-slate-100 mb-1.5">{t}</h3><p className="text-sm text-slate-400">{b}</p></div>))}
        </div>
      </section>

      <section className="bg-slate-950 border-y border-slate-700 mt-14">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="text-center mb-10"><p className={eyebrow}>How work reaches you</p><h2 className={h2}>From a handoff to your queue</h2></div>
          <OpportunityFlow />
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-6 py-16 text-center">
        <p className={eyebrow}>Brokerages and agents</p>
        <h2 className={h2}>Hand-offs are opening soon</h2>
        <p className="text-slate-400 max-w-xl mx-auto">We are building the coordinator network first. If you want a coordinator for your files, write to <a href={`mailto:${SUPPORT}`} className="underline">{SUPPORT}</a> and we will tell you when it opens.</p>
      </section>

      <FinalCta title="Ready to take on more files?" body="Create your account and fill out the short coordinator application." href="/careers" label="Apply as a coordinator" />
    </Page>
  );
}
