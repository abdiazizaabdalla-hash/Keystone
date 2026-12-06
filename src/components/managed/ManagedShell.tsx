'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import NotificationBell from '@/components/NotificationBell';
import { authFetch } from '@/lib/authClient';

export interface ShellNavItem { href: string; label: string; badge?: number }

const isActive = (pathname: string | null, href: string) => {
  if (!pathname) return false;
  if (href === '/dashboard/managed') return pathname === href;
  return pathname === href || pathname.startsWith(href + '/');
};

/** The signed-in frame for RelayManaged: the same header language as the public site (white, bold, solid buttons), with its own words for everything. */
export default function ManagedShell({ items, userName, roleLabel, onTour, onLogout, children }: { items: ShellNavItem[]; userName: string; roleLabel: string; onTour: () => void; onLogout: () => void; children: ReactNode }) {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  const [avatar, setAvatar] = useState('');
  useEffect(() => {
    let live = true;
    const load = () => authFetch('/api/managed/profile').then((r) => r.json()).then((d) => { if (live) setAvatar(String(d.avatarUrl || '')); }).catch(() => {});
    load();
    window.addEventListener('managed-avatar-changed', load);
    return () => { live = false; window.removeEventListener('managed-avatar-changed', load); };
  }, []);
  const initials = (userName || '?').split(/[\s@]+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';

  return (
    <div className="min-h-screen bg-[#f3f6fb] text-[#0f172a] flex flex-col">
      <header className="sticky top-0 z-40 bg-white border-b border-[#cbd5e1] shadow-sm">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center gap-4 sm:gap-8">
          <Link href="/dashboard/managed" className="flex items-center gap-2.5 shrink-0" aria-label="RelayManaged overview">
            <span className="w-9 h-9 bg-white rounded-lg flex items-center justify-center p-1.5 border border-[#cbd5e1]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/relay-icon.png" alt="" className="w-full h-full object-contain" />
            </span>
            <span className="font-brand font-bold text-xl tracking-tight text-[#0f172a]">Relay<span className="text-[#2563eb]">Managed</span></span>
          </Link>
          <nav className="hidden md:flex items-center gap-1 flex-1" aria-label="Main">
            {items.map((i) => {
              const on = isActive(pathname, i.href);
              return (
                <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined} className={`relative px-3.5 py-2 rounded-lg text-sm font-semibold transition ${on ? 'bg-[#2563eb] text-white' : 'text-[#334155] hover:bg-[#e8eef7]'}`}>
                  {i.label}
                  {i.badge ? <span className="ml-1.5 inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-[#dc2626] text-white text-[11px] px-1.5">{i.badge}</span> : null}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-2 ml-auto">
            <button type="button" onClick={onTour} className="hidden sm:inline-flex px-4 py-2 rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-semibold transition">Guided tour</button>
            <NotificationBell variant="topbar" />
            <div className="relative" ref={ref}>
              <button type="button" onClick={() => setMenu((v) => !v)} aria-haspopup="menu" aria-expanded={menu} className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full border border-[#94a3b8] bg-white hover:bg-[#eef2f8] transition">
                {avatar
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={avatar} alt="" className="w-8 h-8 rounded-full object-cover" />
                  : <span className="w-8 h-8 rounded-full bg-[#0f1b3d] text-white text-xs font-bold flex items-center justify-center">{initials}</span>}
                <span className="hidden lg:block text-left leading-tight"><span className="block text-xs font-semibold text-[#0f172a] max-w-32 truncate">{userName}</span><span className="block text-[11px] text-[#475569]">{roleLabel}</span></span>
              </button>
              {menu && (
                <div role="menu" className="absolute right-0 mt-2 w-56 rounded-xl border border-[#cbd5e1] bg-white shadow-xl py-1 z-50">
                  <Link role="menuitem" href="/dashboard/managed/profile" onClick={() => setMenu(false)} className="block px-4 py-2.5 text-sm text-[#0f172a] hover:bg-[#eef2f8]">Your profile</Link>
                  <Link role="menuitem" href="/dashboard/account" onClick={() => setMenu(false)} className="block px-4 py-2.5 text-sm text-[#0f172a] hover:bg-[#eef2f8]">Profile and billing</Link>
                  <Link role="menuitem" href="/dashboard/settings" onClick={() => setMenu(false)} className="block px-4 py-2.5 text-sm text-[#0f172a] hover:bg-[#eef2f8]">Preferences</Link>
                  <button role="menuitem" type="button" onClick={() => { setMenu(false); onTour(); }} className="block w-full text-left px-4 py-2.5 text-sm text-[#0f172a] hover:bg-[#eef2f8]">Guided tour</button>
                  <div className="my-1 border-t border-[#e2e8f0]" />
                  <button role="menuitem" type="button" onClick={onLogout} className="block w-full text-left px-4 py-2.5 text-sm font-semibold text-[#b91c1c] hover:bg-[#fde8e8]">Sign out</button>
                </div>
              )}
            </div>
          </div>
        </div>
        <nav className="md:hidden border-t border-[#e2e8f0] overflow-x-auto" aria-label="Main">
          <div className="flex gap-1 px-3 py-2 min-w-max">
            {items.map((i) => { const on = isActive(pathname, i.href); return <Link key={i.href} href={i.href} className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap ${on ? 'bg-[#2563eb] text-white' : 'text-[#334155] bg-[#eef2f8]'}`}>{i.label}{i.badge ? ` (${i.badge})` : ''}</Link>; })}
          </div>
        </nav>
      </header>
      <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 py-6">{children}</main>
      <footer className="border-t border-[#cbd5e1] bg-white text-xs text-[#475569]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2">
          <span>RelayManaged · vetted coordinators for your files</span>
          <span className="flex gap-4"><Link href="/contact" className="hover:text-[#0f172a]">Contact support</Link><Link href="/how-it-works" className="hover:text-[#0f172a]">How it works</Link></span>
        </div>
      </footer>
    </div>
  );
}
