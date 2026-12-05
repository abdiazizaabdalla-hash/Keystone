import type { Metadata } from 'next';
import Link from 'next/link';
import Page, { Hero, btnPrimary, btnGhost, card, eyebrow, h2, FinalCta, Check } from '@/components/managed-site/Page';
import { StatusFlow, HandoffVisual, Icons } from '@/components/managed-site/Mockups';

export const metadata: Metadata = { title: 'How It Works', description: 'How a brokerage hands a transaction to a RelayManaged coordinator and follows it to closing.' };

const DETAIL = [
  [Icons.hand, 'Hand off', 'An agent or broker submits the executed contract. Relay reads it and builds the file: parties, dates, price and checklist.'],
  [Icons.match, 'Match', 'We offer the file to available coordinators with experience in that state and deal type. A coordinator accepts, and you see the quoted price before it is assigned.'],
  [Icons.work, 'Coordinate', 'The coordinator works the checklist inside Relay. Tasks, deadlines, documents and messages all stay on the file.'],
  [Icons.key, 'Close', 'The coordinator completes the assigned workflow and tracks every open item through closing.'],
];

export default function HowItWorks() {
  return (
    <Page active="/how-it-works">
      <Hero eyebrowText="How it works" title="Hand off a file." accent="Follow it to closing." body="A coordinator from the RelayManaged network works your transaction inside Relay, and you keep full visibility the whole way.">
        <Link href="/contact?role=brokerage" className={btnPrimary}>Book a Consultation</Link>
      </Hero>

      <section className="max-w-6xl mx-auto px-6 py-6 grid lg:grid-cols-2 gap-10 items-center">
        <div className="space-y-4">
          {DETAIL.map(([icon, t, b], i) => (
            <div key={i} className={`${card} flex gap-4`}>
              <div className="w-11 h-11 rounded-xl bg-blue-500/10 flex items-center justify-center flex-shrink-0">{icon}</div>
              <div><h3 className="text-slate-100 font-semibold mb-1">{i + 1}. {t as string}</h3><p className="text-sm text-slate-400">{b as string}</p></div>
            </div>
          ))}
        </div>
        <div className="space-y-5"><HandoffVisual /></div>
      </section>

      <section className="max-w-4xl mx-auto px-6 py-14">
        <div className="text-center mb-8"><p className={eyebrow}>Visibility</p><h2 className={h2}>Everyone sees what they should</h2></div>
        <div className="grid sm:grid-cols-2 gap-x-8 gap-y-3 mb-8">
          <Check><b className="text-slate-100">Brokerage:</b> status across every delegated file, missing documents and upcoming closings.</Check>
          <Check><b className="text-slate-100">Agent:</b> progress on their own files and a direct line to the coordinator.</Check>
          <Check><b className="text-slate-100">Coordinator:</b> only the files assigned to them, with the checklist and documents.</Check>
          <Check><b className="text-slate-100">Messages and documents:</b> kept on the file, not in scattered inboxes.</Check>
        </div>
        <StatusFlow />
      </section>

      <section className="max-w-3xl mx-auto px-6 pb-6 text-center">
        <p className="text-sm text-slate-500">Your brokerage keeps its compliance responsibilities. RelayManaged supports them with visibility and organization.</p>
        <p className="text-sm text-slate-500 mt-3">Everything runs on <a href="https://www.relaytc.com" className="text-blue-400 hover:text-blue-300">Relay</a>, which agents and brokerages can also use directly.</p>
      </section>

      <FinalCta title="See it on your own transactions" body="We will walk through how files would move for your brokerage." href="/contact?role=brokerage" label="Book a Consultation" />
    </Page>
  );
}
