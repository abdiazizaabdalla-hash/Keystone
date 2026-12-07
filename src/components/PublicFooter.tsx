import Link from 'next/link';
import ManagedFooter from '@/components/managed-site/Footer';
import { isManagedBrand } from '@/lib/brand';

export default function PublicFooter() {
  return isManagedBrand ? <ManagedFooter /> : <RelayPublicFooter />;
}

function RelayPublicFooter() {
  return (
    <footer className="border-t border-slate-700">
      <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col sm:flex-row items-center justify-between gap-4">
        <p className="text-sm text-slate-500">© {new Date().getFullYear()} Relay</p>
        <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-slate-400">
          <Link href="/for-agents" className="hover:text-slate-200 transition">For Agents</Link>
          <Link href="/for-tcs" className="hover:text-slate-200 transition">For TCs</Link>
          <Link href="/for-brokerages" className="hover:text-slate-200 transition">For Brokerages</Link>
          <Link href="/pricing" className="hover:text-slate-200 transition">Pricing</Link>
          <Link href="/faq" className="hover:text-slate-200 transition">FAQ</Link>
          <Link href="/auth" className="hover:text-slate-200 transition">Sign In</Link>
          <Link href="/terms" className="hover:text-slate-200 transition">Terms</Link>
          <Link href="/privacy" className="hover:text-slate-200 transition">Privacy</Link>
          <Link href="/security" className="hover:text-slate-200 transition">Security</Link>
        </nav>
      </div>
    </footer>
  );
}
