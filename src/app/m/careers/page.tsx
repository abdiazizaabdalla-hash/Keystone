import type { Metadata } from 'next';
import Link from 'next/link';
import Page, { eyebrow, h2 } from '@/components/managed-site/Page';
import LeadForm from '@/components/managed-site/LeadForm';

export const metadata: Metadata = { title: 'Transaction Coordinator Application', description: 'Apply to join the RelayManaged coordinator network as an independent contractor.' };

export default function Careers() {
  return (
    <Page active="/careers">
      <section className="max-w-3xl mx-auto px-6 pt-16 pb-20">
        <div className="text-center mb-8">
          <p className={eyebrow}>Careers</p>
          <h1 className={`${h2} text-4xl`}>Transaction coordinator application</h1>
          <p className="text-slate-400">Independent contractor position. Now onboarding Texas coordinators. Tell us about your experience and your business.</p>
          <p className="text-sm text-slate-400 mt-3">Want the pay details first? <Link href="/coordinator-terms" className="text-blue-400 font-semibold underline">See how pay works</Link>.</p>
        </div>
        <LeadForm kind="coordinator" />
      </section>
    </Page>
  );
}
