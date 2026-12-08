import type { Metadata } from 'next';
import Link from 'next/link';
import Page, { Hero, btnPrimary, card, eyebrow, h2, Check } from '@/components/managed-site/Page';

// Unlisted: linked only from recruiting outreach and the coordinator invite email, and kept out of search.
export const metadata: Metadata = {
  title: 'Coordinator Terms',
  description: 'What coordinators are paid and how payment works on RelayManaged.',
  robots: { index: false, follow: false },
};

const FACTS = [
  ['$150 minimum', 'Every file pays at least $150. Each offer shows the exact payout for that file before you accept, and it can be higher.'],
  ['Paid on closing', 'You are paid when the file closes. There are no partial payments, and nothing is owed on a file that cancels or expires before closing.'],
  ['Within 24 hours', 'Once closing is confirmed by you and the client, your payout is released within 24 hours through Stripe.'],
  ['Locked when you accept', 'The payout on an offer is fixed the moment you accept it. We give 30 days written notice before changing the base for new offers.'],
];

export default function CoordinatorTerms() {
  return (
    <Page>
      <Hero eyebrowText="For coordinators" title="What you are paid." accent="And when." body="The terms in plain language. The signed coordinator agreement is the binding version, and you review and sign it before you receive any files." />
      <section className="max-w-4xl mx-auto px-6 py-6 grid sm:grid-cols-2 gap-4">
        {FACTS.map(([t, b]) => <div key={t} className={card}><h3 className="text-slate-100 font-semibold mb-1">{t}</h3><p className="text-sm text-slate-400">{b}</p></div>)}
      </section>
      <section className="max-w-3xl mx-auto px-6 py-12">
        <p className={eyebrow}>How it works</p>
        <h2 className={h2}>A file, start to payout</h2>
        <div className="space-y-3 mt-6">
          <Check>We offer you a file in your states and deal types. You have 24 hours to accept.</Check>
          <Check>You work it in the portal: checklist, documents and messages stay on the file.</Check>
          <Check>You confirm closing. The client confirms too, or the file is treated as confirmed 5 business days later.</Check>
          <Check>Your payout is released within 24 hours. A disputed or paused file holds its payout until it is resolved.</Check>
        </div>
        <p className="text-sm text-slate-400 mt-8">You are an independent contractor. You set your own hours, can decline any offer, and handle your own taxes. We send a Form 1099.</p>
        <div className="mt-8"><Link href="/careers" className={btnPrimary}>Apply to join</Link></div>
      </section>
    </Page>
  );
}
