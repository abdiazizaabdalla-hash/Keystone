import type { Metadata } from 'next';
import Page, { eyebrow, h2 } from '@/components/managed-site/Page';
import LeadForm from '@/components/managed-site/LeadForm';

export const metadata: Metadata = { title: 'Contact', description: 'Request a RelayManaged consultation.' };

export default async function Contact({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const { role } = await searchParams;
  return (
    <Page active="/contact">
      <section className="max-w-3xl mx-auto px-6 pt-20 pb-16">
        <div className="text-center mb-8">
          <p className={eyebrow}>Contact</p>
          <h1 className={`${h2} text-4xl`}>Request a consultation</h1>
          <p className="text-slate-400">Tell us about your brokerage and what you need. Pricing is discussed in the consultation, before any transaction is assigned.</p>
        </div>
        <LeadForm kind="consultation" defaultRole={role} />
      </section>
    </Page>
  );
}
