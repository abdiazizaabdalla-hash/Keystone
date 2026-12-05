import type { Metadata } from 'next';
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
          <p className="text-slate-400">Independent contractor position. Tell us about your experience and your business.</p>
        </div>
        <LeadForm kind="coordinator" />
      </section>
    </Page>
  );
}
