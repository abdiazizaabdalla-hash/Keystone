import Header from './Header';
import Footer from './Footer';

export default function Page({ active, children }: { active?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-900">
      <Header active={active} />
      {children}
      <Footer />
    </div>
  );
}

export const eyebrow = 'text-xs font-semibold tracking-wider text-blue-400 uppercase mb-3';
export const h2 = 'font-display text-3xl sm:text-4xl text-slate-100 mb-3';
export const card = 'rounded-2xl border border-slate-700 bg-white p-6 shadow-sm hover:shadow-md transition';
export const btnPrimary = 'inline-flex items-center justify-center px-7 py-3.5 bg-blue-500 hover:bg-blue-400 text-white font-semibold rounded-full transition shadow-md shadow-blue-500/20';
export const btnGhost = 'inline-flex items-center justify-center px-7 py-3.5 border-2 border-slate-600 hover:border-slate-400 text-slate-100 font-semibold rounded-full transition bg-white';

export function Hero({ eyebrowText, title, accent, body, children }: { eyebrowText: string; title: string; accent?: string; body: string; children?: React.ReactNode }) {
  return (
    <section className="max-w-4xl mx-auto px-6 pt-20 pb-12 text-center">
      <p className={`${eyebrow} rise`}>{eyebrowText}</p>
      <h1 className="font-display text-4xl sm:text-5xl text-slate-100 mb-5 rise-2">{title}{accent && <> <span className="text-blue-400">{accent}</span></>}</h1>
      <p className="text-lg text-slate-400 max-w-2xl mx-auto mb-8 rise-3">{body}</p>
      <div className="flex flex-wrap items-center justify-center gap-4 rise-3">{children}</div>
    </section>
  );
}

export function Check({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm text-slate-300">
      <svg className="w-4 h-4 text-blue-400 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
      <span>{children}</span>
    </li>
  );
}

export function FinalCta({ title, body, href, label }: { title: string; body: string; href: string; label: string }) {
  return (
    <section className="max-w-4xl mx-auto px-6 py-16">
      <div className="rounded-3xl bg-slate-950 border border-slate-700 p-10 text-center">
        <h2 className={h2}>{title}</h2>
        <p className="text-slate-400 max-w-xl mx-auto mb-6">{body}</p>
        <a href={href} className={btnPrimary}>{label}</a>
      </div>
    </section>
  );
}
