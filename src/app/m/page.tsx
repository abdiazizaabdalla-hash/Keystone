import Link from 'next/link';
import { btnPrimary, btnGhost, eyebrow, h2, FinalCta, Check } from '@/components/managed-site/Page';
import Header from '@/components/managed-site/Header';
import Footer from '@/components/managed-site/Footer';
import { HandoffVisual, Icons } from '@/components/managed-site/Mockups';
import PortalPreview from '@/components/managed-site/PortalPreview';

const TRUST = [
  [Icons.team, 'Vetted coordinators', 'Independent professionals we review before they join.'],
  [Icons.tag, 'Quote before assignment', 'You see the price before a file is assigned.'],
  [Icons.eye, 'One oversight portal', 'Follow every file, milestone and document.'],
  [Icons.key, 'Built on Relay', 'The same software your agents may already use.'],
];

const WHY = [
  [Icons.hand, 'Cover the overflow', 'Busy season, a vacation, a new agent\'s first deals. Hand off the files you cannot get to and keep every closing on schedule.'],
  [Icons.team, 'Grow without hiring', 'Add coordination capacity file by file. No salary, no training, and nothing to carry in a slow month.'],
  [Icons.eye, 'Keep full visibility', 'Every milestone, deadline and document sits on the file, so you and your agents always know where it stands.'],
  [Icons.tag, 'Know the price first', 'You see the quote before a coordinator is assigned, and you decide whether to go ahead.'],
];

const FAQ = [
  ['Who are the coordinators?', 'Experienced independent transaction coordinators who apply to the network and are vetted by us. They work your files in the RelayManaged portal.'],
  ['What does it cost?', 'We quote per transaction, or by brokerage volume, after a consultation. You see the price before a file is assigned.'],
  ['Can you guarantee a coordinator for every file?', 'Availability depends on location, deal type and demand. We match to available, qualified coordinators and tell you right away if we cannot.'],
  ['How do you vet coordinators?', 'Each coordinator applies, and we review their experience, states served and business before they join. We only offer a file to a coordinator who handles that state and deal type.'],
  ['Can we use both options?', 'Yes. A brokerage can have some agents manage their own files in Relay and hand others to a coordinator, file by file.'],
  ['Does this replace our compliance responsibilities?', 'No. Your brokerage keeps its compliance responsibilities. RelayManaged gives you visibility to support them.'],
];

const ROWS: [string, boolean, boolean, boolean][] = [
  ['Relay transaction software', true, true, true],
  ['Checklists, deadlines and documents on every file', true, true, true],
  ['A professional coordinator works your file', false, true, true],
  ['Quote shown before a coordinator is assigned', false, true, true],
  ['Office-wide oversight portal', false, false, true],
  ['Volume-based agreement for your brokerage', false, false, true],
];

const dash = <span className="text-slate-600">&mdash;</span>;
const tick = <svg className="w-5 h-5 text-blue-500 mx-auto" fill="currentColor" viewBox="0 0 20 20" aria-label="Included"><path fillRule="evenodd" d="M16.7 5.3a1 1 0 010 1.4l-8 8a1 1 0 01-1.4 0l-4-4a1 1 0 011.4-1.4L8 12.6l7.3-7.3a1 1 0 011.4 0z" clipRule="evenodd" /></svg>;

function Option({ tag, title, line, items, cta, href, primary, external }: { tag?: string; title: string; line: string; items: string[]; cta: string; href: string; primary?: boolean; external?: boolean }) {
  const btn = primary ? btnPrimary : btnGhost;
  return (
    <div className={`relative flex flex-col rounded-3xl bg-white p-7 ${primary ? 'border-2 border-blue-500 shadow-xl shadow-blue-500/10' : 'border border-slate-700 shadow-sm'}`}>
      {tag && <span className="absolute -top-3 left-7 text-[11px] font-semibold uppercase tracking-wider bg-blue-500 text-white px-3 py-1 rounded-full">{tag}</span>}
      <h3 className="font-display text-xl text-slate-100 mb-1.5">{title}</h3>
      <p className="text-sm text-slate-400 mb-5 min-h-[40px]">{line}</p>
      <ul className="space-y-2.5 mb-7 flex-1">{items.map((i) => <Check key={i}>{i}</Check>)}</ul>
      {external ? <a href={href} className={`${btn} w-full`}>{cta}</a> : <Link href={href} className={`${btn} w-full`}>{cta}</Link>}
    </div>
  );
}

export default function Home() {
  return (
    <div className="min-h-screen bg-white">
      <Header active="/" />

      <section className="max-w-6xl mx-auto px-6 pt-16 pb-16 grid lg:grid-cols-[1.05fr_1fr] gap-12 items-center">
        <div>
          <p className={`${eyebrow} rise`}>For brokerages and agents</p>
          <h1 className="font-display text-4xl sm:text-6xl text-slate-100 mb-5 rise-2">Every file, <span className="text-blue-500">expertly coordinated.</span></h1>
          <p className="text-lg text-slate-400 mb-8 max-w-xl rise-3">Hand a transaction or listing to an experienced, independent transaction coordinator who works it from contract to closing. Follow every deadline and document in one portal.</p>
          <div className="flex flex-wrap gap-4 rise-3">
            <Link href="/contact?role=brokerage" className={btnPrimary}>Book a Consultation</Link>
            <a href="#options" className={btnGhost}>Compare your options</a>
          </div>
          <p className="text-sm text-slate-500 mt-5">Start with a conversation about your files. We will match you with the right coordinator.</p>
          <p className="text-sm text-slate-500 mt-2">Are you a coordinator? <Link href="/for-coordinators" className="text-blue-500 font-semibold underline">Join the network</Link>.</p>
        </div>
        <HandoffVisual />
      </section>

      <div className="bg-slate-950 border-y border-slate-700">
        <div className="max-w-6xl mx-auto px-6 py-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {TRUST.map(([icon, t, b], i) => (
            <div key={i} className="flex items-start gap-3"><div className="w-10 h-10 rounded-full bg-white border border-slate-700 flex items-center justify-center flex-shrink-0">{icon}</div><div><p className="text-sm font-semibold text-slate-100">{t as string}</p><p className="text-xs text-slate-400">{b as string}</p></div></div>
          ))}
        </div>
      </div>

      <section className="max-w-6xl mx-auto px-6 pt-20">
        <div className="text-center mb-10"><p className={eyebrow}>Why teams use it</p><h2 className={h2}>More capacity the moment you need it</h2><p className="text-slate-400 max-w-2xl mx-auto">Coordinators are independent professionals we vet. They work your file in your portal, so nothing disappears into someone else&rsquo;s inbox.</p></div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {WHY.map(([icon, t, b], i) => (<div key={i} className="rounded-2xl border border-slate-700 bg-white p-6 shadow-sm"><div className="w-11 h-11 rounded-xl bg-blue-500/10 flex items-center justify-center mb-4">{icon}</div><h3 className="font-semibold text-slate-100 mb-1.5">{t as string}</h3><p className="text-sm text-slate-400">{b as string}</p></div>))}
        </div>
      </section>

      <section id="options" className="max-w-6xl mx-auto px-6 py-20 scroll-mt-20">
        <div className="text-center mb-12"><p className={eyebrow}>Choose your option</p><h2 className={h2}>Two ways to get transactions done right</h2><p className="text-slate-400 max-w-2xl mx-auto">Use one, or mix them file by file. Everything runs in your RelayManaged portal.</p></div>
        <div className="grid lg:grid-cols-2 gap-7 items-stretch max-w-4xl mx-auto">
          <Option title="Brokerage program" line="Coordinators and oversight for your whole office." items={['A coordinator bench for your agents', 'Office-wide oversight portal', 'Standardized checklists and workflows', 'Volume-based pricing, quoted up front']} cta="Book a brokerage consultation" href="/contact?role=brokerage" primary tag="Best for brokerages" />
          <Option title="Managed coordination" line="A coordinator works the file for you, file by file." items={['Matched on state and deal type', 'Quote shown before assignment', 'Follow progress in your portal', 'Message your coordinator on the file']} cta="Request a coordinator" href="/contact?role=agent" />
        </div>
      </section>

      <section className="bg-slate-950 border-y border-slate-700">
        <div className="max-w-6xl mx-auto px-6 py-20 grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <p className={eyebrow}>Matched to your transaction</p>
            <h2 className={`${h2} mb-4`}>Hand off a file. We match a coordinator.</h2>
            <ol className="space-y-5 mt-6">
              {[['Submit the contract', 'An agent or broker hands off the file. Relay builds it for you.'], ['Get matched', 'We offer it to available coordinators with experience in that state and deal type.'], ['Follow it to closing', 'The coordinator works the checklist in Relay while you watch every milestone.']].map(([t, b], i) => (
                <li key={t} className="flex gap-4"><span className="w-8 h-8 rounded-full bg-blue-500 text-white text-sm font-semibold flex items-center justify-center flex-shrink-0">{i + 1}</span><div><p className="font-semibold text-slate-100">{t}</p><p className="text-sm text-slate-400">{b}</p></div></li>
              ))}
            </ol>
            <Link href="/how-it-works" className={`${btnGhost} mt-8`}>See how it works</Link>
          </div>
          <div className="rounded-3xl bg-white border border-slate-700 shadow-xl shadow-slate-900/5 p-6">
            <p className="text-xs text-slate-500 mb-4">Illustrative example</p>
            <div className="flex items-center gap-4 mb-5"><span className="w-14 h-14 rounded-full bg-blue-500/15 text-blue-300 text-lg font-semibold flex items-center justify-center">TO</span><div><p className="font-display text-lg text-slate-100">You&rsquo;ve been matched with T. Okafor</p><p className="text-sm text-slate-400">Independent transaction coordinator</p></div></div>
            <dl className="grid grid-cols-2 gap-4 text-sm border-t border-slate-700 pt-5">
              <div><dt className="text-xs text-slate-500">Specializes in</dt><dd className="text-slate-100">Resale, New build</dd></div>
              <div><dt className="text-xs text-slate-500">States</dt><dd className="text-slate-100">OH, PA</dd></div>
              <div><dt className="text-xs text-slate-500">File</dt><dd className="text-slate-100">412 Maple Ave</dd></div>
              <div><dt className="text-xs text-slate-500">Quote</dt><dd className="text-slate-100">Confirmed before start</dd></div>
            </dl>
          </div>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-20">
        <div className="text-center mb-10"><p className={eyebrow}>Compare</p><h2 className={h2}>What&rsquo;s included</h2></div>
        <div className="rounded-3xl border border-slate-700 overflow-x-auto bg-white shadow-sm">
          <table className="w-full text-sm min-w-[640px]">
            <thead><tr className="bg-slate-950 text-slate-100"><th className="text-left p-4 font-medium w-[52%]" /><th className="p-4 font-semibold">Managed coordination</th><th className="p-4 font-semibold text-blue-400">Brokerage program</th></tr></thead>
            <tbody className="divide-y divide-slate-700">{ROWS.map(([l, , b, c]) => (<tr key={l}><td className="p-4 text-slate-300">{l}</td><td className="p-4 text-center">{b ? tick : dash}</td><td className="p-4 text-center">{c ? tick : dash}</td></tr>))}</tbody>
          </table>
        </div>
      </section>

      <section className="bg-slate-950 border-y border-slate-700">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="text-center mb-10"><p className={eyebrow}>Oversight portal</p><h2 className={h2}>See every transaction, from handoff to closing</h2><p className="text-slate-400 max-w-2xl mx-auto">Brokerages see their whole office. Agents see their own files. Everyone follows the same live record of milestones, documents and deadlines.</p></div>
          <PortalPreview />
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-6 py-16">
        <div className="rounded-3xl border border-slate-700 bg-white shadow-sm p-8 flex flex-col sm:flex-row items-start sm:items-center gap-5 justify-between">
          <div><h3 className="font-display text-xl text-slate-100 mb-1">Are you an experienced transaction coordinator?</h3><p className="text-sm text-slate-400 max-w-lg">Add paid files on top of your own clients. We bring the work, you do the coordination, and you are paid for every file that closes.</p></div>
          <Link href="/for-coordinators" className={btnGhost}>Learn about the role</Link>
        </div>
      </section>

      <section className="max-w-3xl mx-auto px-6 py-8">
        <h2 className={`${h2} text-center mb-8`}>Questions</h2>
        <div className="space-y-3">{FAQ.map(([q, a]) => (
          <details key={q} className="group rounded-2xl border border-slate-700 bg-white p-5">
            <summary className="cursor-pointer text-slate-100 font-semibold list-none flex items-center justify-between">{q}<span className="text-slate-500 group-open:rotate-45 transition text-xl leading-none">+</span></summary>
            <p className="text-sm text-slate-400 mt-3">{a}</p>
          </details>
        ))}</div>
      </section>

      <FinalCta title="Ready to choose how your transactions get done?" body="Tell us about your brokerage or your files and we will set up a consultation." href="/contact?role=brokerage" label="Book a Consultation" />
      <Footer />
    </div>
  );
}
