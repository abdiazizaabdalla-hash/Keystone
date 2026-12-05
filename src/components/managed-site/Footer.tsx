import Link from 'next/link';
import Logo from './Logo';

export default function Footer() {
  return (
    <footer className="border-t border-slate-700 mt-10">
      <div className="max-w-6xl mx-auto px-6 py-12 grid gap-8 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="text-sm text-slate-400 mt-4 max-w-xs">Professional transaction coordinators for your brokerage, working inside Relay.</p>
        </div>
        <div className="text-sm">
          <p className="text-slate-200 font-semibold mb-3">Product</p>
          <ul className="space-y-2 text-slate-400">
            <li><Link href="/how-it-works" className="hover:text-slate-200">How It Works</Link></li>
            <li><Link href="/for-coordinators" className="hover:text-slate-200">Coordinators</Link></li>
            <li><Link href="/careers" className="hover:text-slate-200">Careers</Link></li>
            <li><Link href="/contact" className="hover:text-slate-200">Book a Consultation</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="text-slate-200 font-semibold mb-3">Also from Relay</p>
          <ul className="space-y-2 text-slate-400">
            <li><a href="https://www.relaytc.com" className="hover:text-slate-200">Relay software for agents and brokerages</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-800 py-5 text-center text-xs text-slate-500">© {new Date().getFullYear()} RelayManaged, an extension of Relay.</div>
    </footer>
  );
}
