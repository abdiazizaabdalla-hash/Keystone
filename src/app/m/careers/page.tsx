import type { Metadata } from 'next';
import Link from 'next/link';
import Page, { Hero, btnPrimary, btnGhost, card, eyebrow, h2 } from '@/components/managed-site/Page';

export const metadata: Metadata = { title: 'Apply as a coordinator', description: 'Apply to join the RelayManaged coordinator network as an independent contractor.' };

const SUPPORT = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'relaytransactions@gmail.com';

const STEPS = [
  ['1', 'Create your Relay account', 'It takes a minute. Relay asks a few setup questions first, so your account is ready to work files.'],
  ['2', 'Open Managed and apply', 'Choose Managed in the menu and fill in the short application: states, years of experience, your business website, and how many extra files a month you can take.'],
  ['3', 'We review your application', 'We look at your experience and business website. Approved coordinators set their availability, and matching offers reach them.'],
];

export default function Careers() {
  return (
    <Page active="/careers">
      <Hero eyebrowText="Careers" title="Apply to join the" accent="coordinator network." body="This is an independent contractor position. You use your own Relay account, so your own deals and managed files stay in one place.">
        <Link href="/auth?mode=signup" className={btnPrimary}>Create your account</Link>
        <Link href="/auth" className={btnGhost}>I already have an account</Link>
      </Hero>
      <section className="max-w-4xl mx-auto px-6 pb-8">
        <div className="text-center mb-8"><p className={eyebrow}>How to apply</p><h2 className={h2}>Three steps</h2></div>
        <div className="grid md:grid-cols-3 gap-5">
          {STEPS.map(([n, t, b]) => (
            <div key={n} className={card}><p className="text-3xl font-display text-blue-500 mb-1">{n}</p><p className="font-semibold text-slate-100 mb-1">{t}</p><p className="text-sm text-slate-400">{b}</p></div>
          ))}
        </div>
        <p className="text-center text-xs text-slate-500 mt-8 max-w-2xl mx-auto">Opportunities depend on demand, location, qualifications and availability. RelayManaged does not guarantee income or transaction volume, and not every applicant is accepted. Questions? <a href={`mailto:${SUPPORT}`} className="underline">{SUPPORT}</a></p>
      </section>
    </Page>
  );
}
