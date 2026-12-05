import Link from 'next/link';
import Logo from './Logo';

const SUPPORT = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'relaytransactions@gmail.com';

export default function Footer() {
  return (
    <footer className="border-t border-slate-700 mt-10">
      <div className="max-w-6xl mx-auto px-6 py-12 grid gap-8 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="text-sm text-slate-400 mt-4 max-w-xs">Vetted independent transaction coordinators, working inside Relay.</p>
        </div>
        <div className="text-sm">
          <p className="text-slate-200 font-semibold mb-3">Coordinators</p>
          <ul className="space-y-2 text-slate-400">
            <li><Link href="/for-coordinators" className="hover:text-slate-200">What the role is like</Link></li>
            <li><Link href="/careers" className="hover:text-slate-200">Apply</Link></li>
            <li><Link href="/auth" className="hover:text-slate-200">Sign in</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="text-slate-200 font-semibold mb-3">More</p>
          <ul className="space-y-2 text-slate-400">
            <li><a href={`mailto:${SUPPORT}`} className="hover:text-slate-200">Contact us</a></li>
            <li><Link href="/privacy" className="hover:text-slate-200">Privacy</Link></li>
            <li><Link href="/terms" className="hover:text-slate-200">Terms</Link></li>
            <li><a href="https://www.relaytc.com" className="hover:text-slate-200">Relay software</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-800 py-5 text-center text-xs text-slate-500">© {new Date().getFullYear()} RelayManaged, an extension of Relay.</div>
    </footer>
  );
}
