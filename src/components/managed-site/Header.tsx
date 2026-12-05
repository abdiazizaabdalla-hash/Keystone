'use client';
import Link from 'next/link';
import { useState } from 'react';
import Logo from './Logo';

export const NAV = [
  { href: '/', label: 'Home' },
  { href: '/how-it-works', label: 'How It Works' },
  { href: '/for-coordinators', label: 'Coordinators' },
  { href: '/careers', label: 'Careers' },
  { href: '/contact', label: 'Contact' },
];

export default function Header({ active }: { active?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 border-b border-slate-700 bg-white/90 backdrop-blur">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
        <Logo />
        <nav className="hidden md:flex items-center gap-6 text-sm text-slate-300">
          {NAV.map((l) => (
            <Link key={l.href} href={l.href} className={l.href === active ? 'text-slate-100 font-semibold border-b-2 border-blue-500 pb-0.5' : 'hover:text-slate-100 transition'}>{l.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <a href="/auth" className="hidden sm:inline text-sm text-slate-300 hover:text-slate-100 px-2">Sign in</a>
          <Link href="/contact?role=brokerage" className="hidden sm:inline-flex px-5 py-2.5 bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold rounded-full transition whitespace-nowrap">Book a Consultation</Link>
          <button type="button" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)} className="md:hidden p-2 rounded-lg border border-slate-700 text-slate-200">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">{open ? <path strokeLinecap="round" d="M6 6l12 12M6 18L18 6" /> : <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />}</svg>
          </button>
        </div>
      </div>
      {open && (
        <nav className="md:hidden border-t border-slate-700 bg-slate-900 px-4 py-3 flex flex-col">
          {NAV.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="py-2.5 text-slate-200 border-b border-slate-800 last:border-0">{l.label}</Link>
          ))}
          <Link href="/contact?role=brokerage" onClick={() => setOpen(false)} className="mt-3 px-4 py-2.5 bg-blue-500 text-white text-center font-semibold rounded-lg">Book a Consultation</Link>
        </nav>
      )}
    </header>
  );
}
