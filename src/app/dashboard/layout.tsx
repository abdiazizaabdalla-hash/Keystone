'use client';

import ApprovalPopup from '@/components/ApprovalPopup';
import ListingAddedNotice from '@/components/ListingAddedNotice';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { isManagedBrand } from '@/lib/brand';
import ManagedTour, { tourSeen, markTourSeen } from '@/components/managed/ManagedTour';
import ManagedShell from '@/components/managed/ManagedShell';
import { getValidToken, clearSession, authFetch } from '@/lib/authClient';
import NotificationBell from '@/components/NotificationBell';
import ToastHost from '@/components/ToastHost';
import BrokerageWelcome, { resetBrokerageTour } from '@/components/BrokerageWelcome';
import FirstRunGuide, { saveFirstRunGuideDone, resetFirstRunGuideLocal, type GuideKind } from '@/components/FirstRunGuide';
import PageHint from '@/components/PageHint';
import { isTeamPlan } from '@/lib/plans';
import { isFeatureOnClient } from '@/lib/features';
import { savePersona } from '@/lib/persona';
import { useBrokerageOwner, useTeamOwner } from '@/lib/useBrokerageOwner';
import { useBrokerageOperator } from '@/lib/useBrokerageOperator';
import { useBrokerageAdminAccess } from '@/lib/useBrokerageAdminAccess';

// Collapsed sidebar is icon-only -- narrow enough to stay useful on small
// screens without hiding navigation entirely. Expanded shows icon + label.
const SIDEBAR_COLLAPSED_KEY = 'sidebar_collapsed';

const ICON_CLS = 'w-5 h-5 shrink-0';
const NAV_ICONS: Record<string, React.ReactNode> = {
  dashboard: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path d="M3 4a1 1 0 011-1h12a1 1 0 011 1v2a1 1 0 01-1 1H4a1 1 0 01-1-1V4z" />
      <path fillRule="evenodd" d="M3 10a1 1 0 011-1h12a1 1 0 011 1v6a1 1 0 01-1 1H4a1 1 0 01-1-1v-6z" clipRule="evenodd" />
    </svg>
  ),
  messages: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M18 10c0 3.866-3.582 7-8 7a8.841 8.841 0 01-4.083-.98L2 17l1.338-3.123C2.493 12.767 2 11.434 2 10c0-3.866 3.582-7 8-7s8 3.134 8 7zM7 9H5v2h2V9zm8 0h-2v2h2V9zM9 9h2v2H9V9z" clipRule="evenodd" />
    </svg>
  ),
  search: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clipRule="evenodd" />
    </svg>
  ),
  transactions: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5z" />
      <path d="M13 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2h-2z" />
      <path d="M5 11a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5z" />
      <path d="M13 11a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2h-2z" />
    </svg>
  ),
  listings: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" />
    </svg>
  ),
  calendar: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
    </svg>
  ),
  agents: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" />
    </svg>
  ),
  contacts: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zm8 0a3 3 0 11-6 0 3 3 0 016 0zM1.5 17a5.5 5.5 0 0111 0v.5h-11V17zm9.5.5V17a7 7 0 00-.8-3.2A5.5 5.5 0 0118.5 17v.5H11z" />
    </svg>
  ),
  invoices: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M4 4a2 2 0 00-2 2v4a2 2 0 002 2V6h10a2 2 0 00-2-2H4zm2 6a2 2 0 012-2h8a2 2 0 012 2v4a2 2 0 01-2 2H8a2 2 0 01-2-2v-4zm6 4a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
    </svg>
  ),
  automations: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M11.3 1.05a1 1 0 01.64 1.1L11.3 8H16a1 1 0 01.78 1.63l-7 9a1 1 0 01-1.78-.85L8.7 12H4a1 1 0 01-.78-1.63l7-9a1 1 0 011.08-.32z" clipRule="evenodd" />
    </svg>
  ),
  templates: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path d="M4 3a2 2 0 00-2 2v2h16V5a2 2 0 00-2-2H4zM2 9v6a2 2 0 002 2h4V9H2zm8 0v8h6a2 2 0 002-2V9h-8z" />
    </svg>
  ),
  settings: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z" clipRule="evenodd" />
    </svg>
  ),
  compliance: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M6 2a2 2 0 00-2 2v12a2 2 0 002 2h8a2 2 0 002-2V7.414A2 2 0 0015.414 6L12 2.586A2 2 0 0010.586 2H6zm6.707 7.707a1 1 0 00-1.414-1.414L9 10.586 8.207 9.793a1 1 0 00-1.414 1.414l1.5 1.5a1 1 0 001.414 0l3-3z" clipRule="evenodd" />
    </svg>
  ),
  reports: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z" />
    </svg>
  ),
  collaborate: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z" />
    </svg>
  ),
  account: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
      <path d="M15.5 8.5a1 1 0 10-2 0v.5h-.5a1 1 0 100 2h.5v.5a1 1 0 102 0v-.5h.5a1 1 0 100-2h-.5v-.5z" />
    </svg>
  ),
  admin: (
    <svg className={ICON_CLS} fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M10 1L3 5v6c0 4.42 3.05 8.24 7 9 3.95-.76 7-4.58 7-9V5l-7-4zm0 8a2 2 0 110-4 2 2 0 010 4zm0 1c-2.21 0-4 1.34-4 3v1h8v-1c0-1.66-1.79-3-4-3z" clipRule="evenodd" />
    </svg>
  ),
};

// Everyday work first; the rest follows below a divider.
const PRIMARY_NAV = [
  { href: '/dashboard', label: 'Home', icon: 'dashboard' },
  { href: '/dashboard/transactions', label: 'Transactions', icon: 'transactions' },
  { href: '/dashboard/listings', label: 'Listings', icon: 'listings' },
  { href: '/dashboard/calendar', label: 'Calendar', icon: 'calendar' },
  { href: '/dashboard/messages', label: 'Messages', icon: 'messages' },
  { href: '/dashboard/invoices', label: 'Invoices', icon: 'invoices' },
  { href: '/dashboard/automations', label: 'Automations', icon: 'automations' },
] as const;

function isActivePath(pathname: string | null, href: string) {
  if (!pathname) return false;
  if (href === '/dashboard') return pathname === '/dashboard';
  return pathname === href || pathname.startsWith(href + '/');
}

function NavLink({
  href,
  label,
  icon,
  collapsed,
  active = false,
  tone = 'default',
  badge = 0,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
  collapsed: boolean;
  active?: boolean;
  tone?: 'default' | 'admin';
  badge?: number;
}) {
  const colors = active
    ? 'bg-blue-500/20 text-white ring-1 ring-blue-400/30'
    : tone === 'admin'
      ? 'text-amber-200 hover:bg-amber-500/10'
      : 'text-slate-300 hover:bg-white/5 hover:text-white';
  return (
    <Link
      href={href}
      data-tour={`nav-${label.toLowerCase()}`}
      title={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
      className={`relative flex items-center rounded-xl transition font-medium ${
        collapsed ? 'justify-center px-0 py-2 short:py-1.5 tiny:py-1' : 'gap-2.5 px-3 py-2 short:py-1.5 tiny:py-1'
      } ${colors}`}
    >
      {icon}
      {!collapsed && <span className="truncate">{label}</span>}
      {badge > 0 &&
        (collapsed ? (
          <span className="absolute top-1.5 right-2 w-2.5 h-2.5 rounded-full bg-red-500" />
        ) : (
          <span className="ml-auto min-w-[1.25rem] h-5 px-1.5 rounded-full bg-red-500 text-white text-xs font-semibold flex items-center justify-center">
            {badge > 99 ? '99+' : badge}
          </span>
        ))}
    </Link>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isLoading, setIsLoading] = useState(true);
  const [userName, setUserName] = useState('');
  const [plan, setPlan] = useState<string | null>(null);
  const [automationAllowed, setAutomationAllowed] = useState(false);
  // Presentation only (see lib/accountType.ts): an agent running their own deals does not see coordinator-only items.
  const [isAgentAccount, setIsAgentAccount] = useState(false);
  // An agent with their own workspace keeps the Invoices tab (their own invoices, not the coordinator's).
  const [hasWorkspace, setHasWorkspace] = useState(false);
  // An agent inside a brokerage has no plan of their own to show or upgrade; only the broker sees the plan.
  const [fromBrokerage, setFromBrokerage] = useState(false);
  // The brokerage's plan has ended: this workspace is read-only (the server enforces it; this only explains it).
  const [readOnly, setReadOnly] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [starterPaid, setStarterPaid] = useState(false);
  const [trial, setTrial] = useState<{
    applies: boolean;
    trialEndsAt: string | null;
    expired: boolean;
    endedBy: 'time' | null;
    daysLeft: number | null;
    // Set when an admin gave a paid plan free until a date (so the banner names that plan and its price).
    plan?: string;
    planName?: string;
    price?: string;
  } | null>(null);
  const [startingCheckout, setStartingCheckout] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  // Phones only: the sidebar is replaced by a top bar with a slide-down menu.
  const [mobileOpen, setMobileOpen] = useState(false);
  // Unread team messages (Team/Brokerage plans) -- shown on the Collaborate link, or on Messages for a broker and for brokerage agents.
  const [teamUnread, setTeamUnread] = useState(0);
  // Unread private broker and agent messages (the brokerage feature only).
  const [privateUnread, setPrivateUnread] = useState(0);
  // New-account first-run guide (see components/FirstRunGuide.tsx). restartKey
  // is bumped by the "Tutorial" menu entry to bring the welcome screen back.
  const [guides, setGuides] = useState<Record<GuideKind, boolean>>({ transaction: false, listing: false });
  const [guideKind, setGuideKind] = useState<GuideKind | null>(null);
  const [guideRestartKey, setGuideRestartKey] = useState(0);
  const [tutorialMenuOpen, setTutorialMenuOpenRaw] = useState(false);
  // RelayManaged has its own tour; Relay's tutorials never open there.
  const [managedTourOpen, setManagedTourOpen] = useState(false);
  // What this person is on RelayManaged (the login is shared with relaytc.com). Until approved, a Relay account sees only the apply screen.
  const [managedRole, setManagedRole] = useState<{ role: string; coordinatorStatus: string | null; relayPlan: string | null; isBrokerOwner?: boolean } | null>(null);
  const setTutorialMenuOpen = (open: boolean) => { if (isManagedBrand && open) setManagedTourOpen(true); else setTutorialMenuOpenRaw(open); };
  // First-visit page pointers (Contacts, Invoices): which the account has already seen.
  const [seenHints, setSeenHints] = useState<string[]>([]);
  const [hintsEligible, setHintsEligible] = useState(false);
  const seenHintsRef = useRef<Set<string>>(new Set());
  const markHintSeen = useCallback((id: string) => {
    if (seenHintsRef.current.has(id)) return;
    seenHintsRef.current.add(id);
    setSeenHints((prev) => (prev.includes(id) ? prev : [...prev, id]));
    authFetch('/api/auth/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seenHint: id }),
    }).catch(() => {});
  }, []);
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (!isManagedBrand || isLoading) return;
    let alive = true;
    authFetch('/api/managed/me').then((r) => (r.ok ? r.json() : null)).then((d) => { if (alive && d) setManagedRole({ role: d.role, coordinatorStatus: d.coordinatorStatus, relayPlan: d.relayPlan ?? null }); }).catch(() => {});
    return () => { alive = false; };
  }, [isLoading]);
  const managedLimited = managedRole !== null && (managedRole.role === 'visitor' || (managedRole.role === 'coordinator' && !['active', 'paused'].includes(managedRole.coordinatorStatus || '')));
  // On RelayManaged a coordinator only receives files. Their own deals are run on relaytc.com.
  useEffect(() => {
    if (!isManagedBrand || !pathname || managedRole?.role !== 'coordinator') return;
    if (pathname === '/dashboard/transactions/new' || pathname === '/dashboard/transactions/import') router.replace('/dashboard/managed/relay');
  }, [managedRole, pathname, router]);
  useEffect(() => {
    if (!isManagedBrand || !managedLimited || !pathname) return;
    const ok = pathname === '/dashboard/managed' || pathname.startsWith('/dashboard/account') || pathname.startsWith('/dashboard/settings');
    if (!ok) router.replace('/dashboard/managed');
  }, [managedLimited, pathname, router]);

  // The transaction tour runs first; the listing tour follows it (or runs alone) until each is done.
  const nextGuide = (g: Record<GuideKind, boolean>): GuideKind | null => (g.transaction ? 'transaction' : g.listing ? 'listing' : null);

  const startGuide = (kind: GuideKind) => {
    resetFirstRunGuideLocal(kind);
    resetBrokerageTour();
    setTutorialMenuOpen(false);
    setMobileOpen(false);
    setGuides((prev) => ({ ...prev, [kind]: true }));
    setGuideKind(kind);
    setGuideRestartKey((k) => k + 1);
    saveFirstRunGuideDone(kind, false);
  };

  const handleGuideFinished = (kind: GuideKind) => {
    const next = { ...guides, [kind]: false };
    setGuides(next);
    setGuideKind(nextGuide(next));
    setGuideRestartKey((k) => k + 1);
  };

  useEffect(() => {
    if (!isTeamPlan(plan) && !(isFeatureOnClient('brokerage') && isAgentAccount && hasWorkspace)) return;
    let cancelled = false;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await authFetch('/api/team/messages/summary');
        if (!res.ok || cancelled) return;
        const json = await res.json();
        setTeamUnread(typeof json.total === 'number' ? json.total : 0);
        if (isFeatureOnClient('brokerage')) {
          const pm = await authFetch('/api/brokerage-messages');
          if (pm.ok && !cancelled) {
            const pj = await pm.json();
            setPrivateUnread(typeof pj.unread === 'number' ? pj.unread : 0);
          }
        }
      } catch {
        // Non-critical -- the badge just doesn't update.
      }
    };
    load();
    const id = window.setInterval(load, 30000);
    window.addEventListener('team-chat-read', load);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      window.removeEventListener('team-chat-read', load);
    };
  }, [plan, isAgentAccount, hasWorkspace]);

  // Default to collapsed on small screens (phones/narrow tablets) so the
  // nav doesn't eat most of the viewport, but respect an explicit choice
  // the user already made on this device.
  useEffect(() => {
    const initCollapsed = async () => {
      // Deferred a tick past mount (matching the checkAuth effect's own
      // async pattern below) so the client's first render always matches
      // the server-rendered markup before this reads client-only state.
      await Promise.resolve();
      try {
        const stored = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
        if (stored === 'true' || stored === 'false') {
          setCollapsed(stored === 'true');
        } else if (window.innerWidth < 768) {
          setCollapsed(true);
        }
      } catch {
        // localStorage can throw in some private-browsing modes -- the
        // sidebar just defaults to expanded, which is harmless.
      }
    };
    initCollapsed();
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // Non-critical -- the preference just won't persist.
      }
      return next;
    });
  };

  useEffect(() => {
    const checkAuth = async () => {
      // getValidToken transparently refreshes an expired/expiring token
      // using the stored refresh_token, so a session doesn't silently break
      // an hour into use.
      const token = await getValidToken();
      if (!token) {
        router.push('/auth');
        return;
      }

      // isLoading only clears once we know whether this account needs to
      // be bounced to /onboarding first -- otherwise the dashboard would
      // flash on screen for a moment before the redirect kicks in (e.g.
      // someone who confirmed their email, abandoned Stripe Checkout, and
      // just signed back in directly instead of finishing setup). See
      // lib/onboarding.ts for what "needs onboarding" means.
      try {
        const res = await authFetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json();
          // An agent-portal session has no business in the TC dashboard at
          // all -- send it to its own hub instead of falling through to
          // the onboarding check below, which would always say "yes" for
          // an account that will never have agents-table rows of its own.
          // See /api/auth/me's isAgentUser branch for why this can happen.
          if (data.isAgent) {
            router.replace('/agent');
            return;
          }
          if (data.needsOnboarding) {
            router.replace('/onboarding');
            return;
          }
          setPlan(data.plan || 'starter');
          setAutomationAllowed(data.automationAllowed === true);
          setIsAgentAccount(data.accountType === 'agent');
          // An agent has no agents list or agent profiles to manage (they are the agent); send them back if they land there.
          if ((data.accountType === 'agent' || data.agentWorkspace) && window.location.pathname.startsWith('/dashboard/agents')) {
            router.replace('/dashboard');
            return;
          }
          savePersona({ accountType: data.accountType === 'agent' ? 'agent' : 'tc', coordinationMode: data.coordinationMode ?? null, workspace: Boolean(data.agentWorkspace) || data.accountType === 'agent' });
          setHasWorkspace(Boolean(data.agentWorkspace));
          setFromBrokerage(data.agentLevel === 'basic' || data.inBrokerage === true);
          setReadOnly(data.readOnly === true);
          setTrial(data.trial || null);
          setStarterPaid(data.starterPaid === true);
          setUserName(data.fullName || data.email || '');
          setIsAdmin(Boolean(data.is_admin));
          const g = {
            transaction: Boolean(data.firstRunGuides?.transaction),
            listing: Boolean(data.firstRunGuides?.listing),
          };
          if (isManagedBrand) {
            const uid = typeof window !== 'undefined' ? localStorage.getItem('user_id') : null;
            if (!tourSeen(uid)) { markTourSeen(uid); setManagedTourOpen(true); }
          } else {
            setGuides(g);
            setGuideKind(nextGuide(g));
          }
          const seen: string[] = Array.isArray(data.seenHints) ? data.seenHints : [];
          seenHintsRef.current = new Set(seen);
          setSeenHints(seen);
          setHintsEligible(isManagedBrand ? false : Boolean(data.hintsEligible));
        }
      } catch {
        // Non-critical — the plan badge just won't show.
      }

      setIsLoading(false);
    };

    checkAuth();
  }, [router]);

  const handleLogout = () => {
    clearSession();
    router.push('/auth');
  };

  // Starts Checkout for the $19/mo Starter price -- used by the trial
  // banner's "Add payment" button once the trial's actually expired. Same
  // flow the Account page uses for Pro/Team, just with plan: 'starter'.
  const startStarterCheckout = async () => {
    setStartingCheckout(true);
    try {
      const res = await authFetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: trial?.plan || 'starter' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to start checkout');
      window.location.href = data.url;
    } catch {
      setStartingCheckout(false);
    }
  };

  // Brokers manage their agents from Collaborate, so the separate Agents page is for coordinators and independent agents' coordinators only.
  // While we are still finding out who owns a team plan, hide it for team-plan users rather than flash it.
  const brokerOwner = useBrokerageOwner();
  const brokerageAdmin = useBrokerageAdminAccess();
  const brokerOperator = useBrokerageOperator();
  const teamOwner = useTeamOwner();
  const showAgentsNav = !isAgentAccount && brokerOwner !== true && !(brokerOwner === null && isFeatureOnClient('brokerage') && isTeamPlan(plan));
  // Agents in a brokerage use the same Collaborate hub as their broker (no separate Brokerage page).
  const agentCollaborate = isFeatureOnClient('brokerage') && isAgentAccount && hasWorkspace;

  // A broker and agents in a brokerage read everything under Messages, so the unread count sits there and not on Collaborate.
  const messagesBadge = isFeatureOnClient('brokerage') && (brokerOwner === true || agentCollaborate);
  const messagesUnread = messagesBadge ? teamUnread + privateUnread : 0;
  const collaborateUnread = messagesBadge ? 0 : teamUnread;

  // Automations is last, and only where the feature is on and the account can use it (not a free or Basic agent login).
  // A broker (or an administrator they added) also gets Compliance and Reports, right after the everyday pages.
  const brokerDesk = brokerOwner === true || brokerageAdmin?.delegated === true || teamOwner === true;
  // RelayManaged has its own menu: its home, the files being coordinated, messages, and the account. None of Relay's
  // brokerage, agent-roster, invoicing or automation pages appear here.
  const MANAGED_SIDE = [
    { href: '/dashboard/managed', label: 'Overview', icon: 'dashboard' },
    { href: '/dashboard/transactions', label: 'Transactions', icon: 'transactions' },
    { href: '/dashboard/listings', label: 'Listings', icon: 'listings' },
    { href: '/dashboard/messages', label: 'Inbox', icon: 'messages' },
    { href: '/dashboard/calendar', label: 'Calendar', icon: 'calendar' },
  ];
  const baseNav: { href: string; label: string; icon: string }[] = PRIMARY_NAV.filter((i) => {
    if (i.href === '/dashboard/invoices') return true; // a self-serve agent runs their own deals, so invoices, automations and templates are theirs too
    // A broker's Automations are the brokerage's own rules, so they do not depend on the agent automation feature.
    if (i.href === '/dashboard/automations' && (brokerOperator === true || teamOwner === true)) return true;
    if (i.href === '/dashboard/automations') return isFeatureOnClient('automation') && automationAllowed;
    return true;
  });
  // Layout: the sidebar holds the day-to-day work on a deal (Home to Invoices, plus Contacts). The top banner holds how the
  // office is run (desk, reports, automations, templates, people) with search, notifications and the account menu at its right.
  const sideItems: { href: string; label: string; icon: string }[] = isManagedBrand ? MANAGED_SIDE : [
    ...baseNav.filter((i) => i.href !== '/dashboard/automations'),
    { href: '/dashboard/contacts', label: 'Contacts', icon: 'contacts' },
  ];
  const bannerItems: { href: string; label: string; icon: string; badge?: number }[] = isManagedBrand ? [] : [
    ...(brokerDesk
      ? [
          { href: '/dashboard/compliance', label: teamOwner === true ? 'Team desk' : 'Compliance', icon: 'compliance' },
          { href: '/dashboard/reports', label: 'Reports', icon: 'reports' },
        ]
      : []),
    ...baseNav.filter((i) => i.href === '/dashboard/automations'),
    ...(isFeatureOnClient('templates') ? [{ href: '/dashboard/templates', label: 'Templates', icon: 'templates' }] : []),
    ...(isTeamPlan(plan) || agentCollaborate ? [{ href: '/dashboard/collaborate', label: 'Collaborate', icon: 'collaborate', badge: collaborateUnread }] : []),
    ...(showAgentsNav ? [{ href: '/dashboard/agents', label: 'Agents', icon: 'agents' }] : []),
    ...(isFeatureOnClient('managed') ? [{ href: '/dashboard/managed', label: 'Managed', icon: 'collaborate' }] : []),
    ...(brokerageAdmin?.delegated ? [{ href: '/dashboard/brokerage-admin', label: 'Brokerage agents', icon: 'collaborate' }] : []),
  ];
  const moreItems: { href: string; label: string; icon: string; badge?: number }[] = [
    { href: '/dashboard/search', label: 'Search', icon: 'search' },
    { href: '/dashboard/settings', label: 'Settings', icon: 'settings' },
    { href: '/dashboard/account', label: 'Account', icon: 'account' },
    ...(isAdmin ? [{ href: '/dashboard/admin', label: 'Admin', icon: 'admin' }] : []),
    ...(isAdmin && isFeatureOnClient('managed') ? [{ href: '/dashboard/admin/managed', label: 'Managed admin', icon: 'admin' }] : []),
  ].filter((i) => !(isManagedBrand && i.href === '/dashboard/admin'));

  // Only a paid tier (Pro / Team) is ever named on screen, and never on an agent inside a brokerage.
  const showPlanChip = !isManagedBrand && Boolean(plan) && plan !== 'starter' && !fromBrokerage;
  // A brokerage's own account (owner or managing account) is labelled Brokerage, never Team.
  const chipLabel = brokerOwner === true || brokerageAdmin?.delegated === true || plan === 'brokerage' ? 'Brokerage' : plan ?? '';

  // Logged-in screens run a little more zoomed out than the public site, so there is room for the work.
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.fontSize;
    root.style.fontSize = isManagedBrand ? '90%' : '80%';
    return () => { root.style.fontSize = before; };
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen app-bg flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 rounded-full border-4 border-slate-600 border-t-blue-400 animate-spin mx-auto mb-4" />
          <p className="text-slate-400">Loading...</p>
        </div>
      </div>
    );
  }

  if (isManagedBrand) {
    const items = managedLimited ? [{ href: '/dashboard/managed', label: 'Overview' }] : [
      ...MANAGED_SIDE.map((i) => ({ href: i.href, label: i.label, badge: i.href === '/dashboard/messages' ? messagesUnread : 0 })),
      // A coordinator keeps a list of the agents they serve (the clients on their managed files), with each agent's details and messages.
      ...(managedRole?.role === 'coordinator' ? [{ href: '/dashboard/agents', label: 'Agents' }, { href: '/dashboard/managed/relay', label: 'Run on Relay' }] : []),
      ...(managedRole && managedRole.role !== 'coordinator' && managedRole.role !== 'admin' ? [{ href: '/dashboard/managed/roster', label: 'Roster' }] : []),
      { href: '/dashboard/managed/payments', label: 'Payments' },
      { href: '/dashboard/managed/profile', label: 'Profile' },
      ...(isAdmin && isFeatureOnClient('managed') ? [{ href: '/dashboard/admin/managed', label: 'Operations' }] : []),
    ];
    return (
      <>
        <ManagedShell items={items} userName={userName} roleLabel={isAdmin ? 'Administrator' : brokerOwner === true || managedRole?.isBrokerOwner ? 'Brokerage' : isAgentAccount ? 'Agent' : 'Coordinator'} onTour={() => setManagedTourOpen(true)} onLogout={handleLogout}>
          {children}
          <ToastHost />
        </ManagedShell>
        <ManagedTour open={managedTourOpen} onClose={() => setManagedTourOpen(false)} isAdmin={isAdmin} brokerOwner={brokerOwner} />
      </>
    );
  }

  return (
    <div className="h-screen app-bg flex flex-col md:flex-row overflow-hidden">
      {/* Phones: compact top bar + menu (the desktop sidebar below is hidden under md) */}
      <div className="md:hidden shrink-0 relative z-40 bg-slate-950/70 backdrop-blur border-b border-white/10">
        <div className="flex items-center justify-between px-4 py-2.5">
          <Link href="/dashboard" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
            <span className="w-8 h-8 bg-white rounded-lg flex items-center justify-center p-1">
              <img src="/relay-icon.png" alt="Relay TC" className="w-full h-full object-contain" />
            </span>
            <span className="text-white font-display font-semibold">{isManagedBrand ? 'RelayManaged' : 'Relay TC'}{showPlanChip && (
              <span className="ml-2 align-middle text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-md border bg-blue-500/20 text-blue-300 border-blue-500/40">
                {chipLabel}
              </span>
            )}</span>
          </Link>
          <div className="flex items-center">
          <NotificationBell variant="topbar" />
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="p-2.5 -mr-2 text-slate-300 hover:text-slate-100 hover:bg-slate-700 rounded-lg transition"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              {mobileOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
          </div>
        </div>
        {mobileOpen && (
          <div className="absolute left-0 right-0 top-full max-h-[calc(100vh-56px)] overflow-y-auto bg-slate-900 border-b border-white/10 shadow-xl px-3 pb-3 space-y-1">
            {[
              ...sideItems.map((i) => ({ href: i.href, label: i.href === '/dashboard/messages' && messagesUnread > 0 ? `Messages (${messagesUnread})` : i.label })),
              ...bannerItems.map((i) => ({ href: i.href, label: i.badge && i.badge > 0 ? `${i.label} (${i.badge})` : i.label })),
              { href: '/dashboard/search', label: 'Search' },
              { href: '/dashboard/settings', label: 'Settings' },
              { href: '/dashboard/account', label: plan ? `Account · ${plan.charAt(0).toUpperCase()}${plan.slice(1)} plan` : 'Account' },
              ...(isAdmin ? [{ href: '/dashboard/admin', label: 'Admin' }] : []),
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                aria-current={isActivePath(pathname, item.href) ? 'page' : undefined}
                className={`block px-4 py-3.5 rounded-xl font-medium transition ${
                  isActivePath(pathname, item.href)
                    ? 'bg-blue-600 text-white'
                    : item.label === 'Admin'
                      ? 'text-amber-200 hover:bg-white/5'
                      : 'text-slate-200 hover:bg-white/5'
                }`}
              >
                {item.label}
              </Link>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setTutorialMenuOpen(true);
              }}
              className="w-full text-left px-4 py-3 rounded-lg font-medium text-slate-300 hover:bg-white/5 border-t border-white/10 mt-1 transition"
            >
              Tutorial
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full text-left px-4 py-3 rounded-lg font-medium text-slate-300 hover:bg-red-900/30 hover:text-red-300 border-t border-white/10 mt-1 transition"
            >
              Logout
            </button>
          </div>
        )}
      </div>

      {/* Sidebar (tablet and desktop) */}
      <div
        className={`${
          collapsed ? 'w-14' : 'w-44'
        } shrink-0 h-full bg-slate-950/50 backdrop-blur border-r border-white/10 hidden md:flex flex-col transition-all duration-200`}
      >
        {/* Logo */}
        <div
          className={`border-b border-white/10 flex items-center ${
            collapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-3 tiny:py-2'
          }`}
        >
          <Link href="/dashboard" className="flex items-center gap-3 min-w-0" title={collapsed ? 'Relay TC' : undefined}>
            <span className="w-9 h-9 bg-white rounded-lg flex items-center justify-center p-1.5 shadow-sm shrink-0">
              <img src="/relay-icon.png" alt="Relay TC" className="w-full h-full object-contain" />
            </span>
            {!collapsed && (
              <div className="min-w-0">
                <h1 className="text-white font-display font-semibold text-base truncate">Relay TC</h1>
                {showPlanChip && (
                  <span className="inline-block mt-0.5 text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-md border bg-blue-500/20 text-blue-300 border-blue-500/40">
                    {chipLabel}
                  </span>
                )}
              </div>
            )}
          </Link>
          {!collapsed && (
            <button
              onClick={toggleCollapsed}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="shrink-0 p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded-md transition"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
              </svg>
            </button>
          )}
        </div>
        {collapsed && (
          <div className="flex justify-center py-2 border-b border-white/10">
            <button
              onClick={toggleCollapsed}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded-md transition"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        )}

        {/* Navigation */}
        <nav className={`flex-1 min-h-0 overflow-y-auto py-2 tiny:py-1.5 space-y-0.5 ${collapsed ? 'px-1.5' : 'px-2'}`}>
          {sideItems.map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              label={item.label}
              collapsed={collapsed}
              active={isActivePath(pathname, item.href)}
              badge={item.href === '/dashboard/messages' ? messagesUnread : 0}
              icon={NAV_ICONS[item.icon]}
            />
          ))}
          {bannerItems.length > 0 && (
            <>
              <div className="my-2 border-t border-white/10" />
              {!collapsed && <p className="px-3 pt-1 pb-1 text-[10px] uppercase tracking-wider text-slate-500">Manage</p>}
              {bannerItems.map((item) => (
                <NavLink
                  key={item.href}
                  href={item.href}
                  label={item.label}
                  collapsed={collapsed}
                  active={isActivePath(pathname, item.href)}
                  badge={item.badge ?? 0}
                  icon={NAV_ICONS[item.icon]}
                />
              ))}
            </>
          )}
          <div className="my-2 border-t border-white/10" />
          {moreItems.map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              label={item.label}
              collapsed={collapsed}
              active={isActivePath(pathname, item.href)}
              tone={item.href === '/dashboard/admin' ? 'admin' : 'default'}
              icon={NAV_ICONS[item.icon]}
            />
          ))}
          <button
            type="button"
            onClick={() => setTutorialMenuOpen(true)}
            title={collapsed ? 'Tutorial' : 'Open a quick tutorial'}
            className={`w-full flex items-center rounded-xl transition font-medium text-slate-300 hover:bg-white/5 hover:text-white ${collapsed ? 'justify-center px-0 py-2 short:py-1.5 tiny:py-1' : 'gap-2.5 px-3 py-2 short:py-1.5 tiny:py-1'}`}
          >
            <svg className={ICON_CLS} fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 20 20"><path strokeLinecap="round" strokeLinejoin="round" d="M10 5.5C8.6 4.4 6.5 4 3.5 4v11c3 0 5.1.4 6.5 1.5 1.4-1.1 3.5-1.5 6.5-1.5V4c-3 0-5.1.4-6.5 1.5zM10 5.5v11" /></svg>
            {!collapsed && <span>Tutorial</span>}
          </button>
        </nav>

        <div className={`border-t border-white/10 space-y-1 ${collapsed ? 'p-1.5' : 'p-2.5'}`}>
          {userName && !collapsed && <p className="px-2 text-xs font-semibold text-slate-200 truncate tiny:hidden">{userName}</p>}
          {plan && !fromBrokerage && !collapsed && (
            <p className="px-2 text-[11px] text-slate-400">
              {showPlanChip ? <span className="text-slate-200 font-semibold capitalize">{chipLabel}</span> : starterPaid ? <span className="text-slate-200 font-semibold">Starter</span> : 'Free'} plan{' '}
              <Link href="/dashboard/account" className="text-blue-400 hover:text-blue-300">{showPlanChip || starterPaid ? 'Manage' : 'Upgrade'}</Link>
            </p>
          )}
          <NotificationBell variant="sidebar" collapsed={collapsed} sidebarRem={11} />
          <button
            onClick={handleLogout}
            title={collapsed ? 'Logout' : undefined}
            className={`w-full flex items-center justify-center text-slate-300 hover:bg-red-900/30 hover:text-red-300 rounded-lg transition text-sm py-1.5 ${collapsed ? 'px-0' : 'px-4'}`}
          >
            {collapsed ? '⏻' : 'Logout'}
          </button>
        </div>

      </div>

      {/* Main Content */}
      <div className="flex-1 min-w-0 overflow-auto">
        {readOnly && (
          <div className="px-6 py-3 bg-amber-900/30 border-b border-amber-700/60" role="status">
            <p className="text-sm text-amber-100 font-semibold">Your workspace is read-only for now</p>
            <p className="text-sm text-amber-200/90">Your brokerage&apos;s Relay plan has ended. Your deals, listings and messages are all still here and you can keep messaging, but you cannot add or change anything until your broker upgrades to Brokerage Pro.</p>
          </div>
        )}
        {trial?.applies && trial.expired && (
          <div className="px-6 py-3 bg-red-900/40 border-b border-red-700 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-red-200">
              {trial.planName ? `Your free ${trial.planName} period has ended.` : 'Your free trial has ended.'} Add payment to keep creating and editing on Relay.
            </p>
            <button
              onClick={startStarterCheckout}
              disabled={startingCheckout}
              className="px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold rounded-lg transition disabled:opacity-50 whitespace-nowrap"
            >
              {startingCheckout ? 'Redirecting…' : `Add payment — ${trial?.price || '$19'}/month`}
            </button>
          </div>
        )}
        {trial?.applies && !trial.expired && trial.daysLeft !== null && trial.daysLeft <= 7 && (
          <div className="px-6 py-2.5 bg-blue-900/30 border-b border-blue-700/60 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-blue-200">
              {trial.daysLeft === 0
                ? `Your free ${trial.planName ? `${trial.planName} period` : 'trial'} ends today.`
                : `Your free ${trial.planName ? `${trial.planName} period` : 'trial'} ends in ${trial.daysLeft} day${trial.daysLeft === 1 ? '' : 's'}.`}{' '}
              Then it&apos;s {trial.price || '$19'}/month to keep going.
            </p>
            <Link href="/dashboard/account" className="text-xs text-blue-300 hover:text-blue-200 font-medium whitespace-nowrap">
              Manage billing
            </Link>
          </div>
        )}
        {isAgentAccount && hasWorkspace && isFeatureOnClient('agent_workspace') && <ListingAddedNotice />}
        {children}
      <ToastHost />
      </div>
      {isFeatureOnClient('automation') && automationAllowed && brokerOperator !== true && <ApprovalPopup />}
      {guideKind && brokerOwner === true && (
        <BrokerageWelcome
          onClose={(done) => {
            if (done) {
              saveFirstRunGuideDone('transaction', true);
              saveFirstRunGuideDone('listing', true);
              setGuides({ transaction: false, listing: false });
            }
            setGuideKind(null);
          }}
        />
      )}
      {isManagedBrand && <ManagedTour open={managedTourOpen} onClose={() => setManagedTourOpen(false)} isAdmin={isAdmin} brokerOwner={brokerOwner} />}
      {guideKind && brokerOwner === false && <FirstRunGuide key={`${guideKind}-${guideRestartKey}`} kind={guideKind} restartKey={guideRestartKey} onFinished={handleGuideFinished} onHintSeen={markHintSeen} />}
      {hintsEligible && <PageHint seen={seenHints} suspended={guideKind !== null || tutorialMenuOpen} onSeen={markHintSeen} />}
      {tutorialMenuOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Tutorials" onClick={() => setTutorialMenuOpen(false)}>
          <div className="w-full max-w-sm bg-slate-800 border border-slate-600 rounded-2xl p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-display font-semibold text-slate-100 mb-1">Tutorials</h2>
            <p className="text-sm text-slate-400 mb-4">Walk through the real screens again, as many times as you like.</p>
            <div className="space-y-2.5">
              {brokerOwner === true ? (
                <button type="button" onClick={() => startGuide('transaction')} className="w-full text-left px-4 py-3 bg-blue-500 hover:bg-blue-400 text-white font-semibold rounded-xl transition">
                  Brokerage welcome
                  <span className="block text-xs font-normal text-blue-100">Invite agents, compliance, automations and reports</span>
                </button>
              ) : (
                <>
              <button type="button" onClick={() => startGuide('transaction')} className="w-full text-left px-4 py-3 bg-blue-500 hover:bg-blue-400 text-white font-semibold rounded-xl transition">
                Transactions tour
                <span className="block text-xs font-normal text-blue-100">Add an agent, create a deal, explore it</span>
              </button>
              <button type="button" onClick={() => startGuide('listing')} className="w-full text-left px-4 py-3 border border-slate-500 text-slate-100 hover:bg-white/10 font-semibold rounded-xl transition">
                Listings tour
                <span className="block text-xs font-normal text-slate-400">Create a listing, offers, showings, documents</span>
              </button>
                </>
              )}
            </div>
            <button type="button" onClick={() => setTutorialMenuOpen(false)} className="mt-4 text-sm text-slate-400 hover:text-slate-200 transition">
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
