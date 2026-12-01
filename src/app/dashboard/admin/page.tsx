'use client';

import { Fragment, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authFetch, AuthRequiredError } from '@/lib/authClient';
import { getPlan } from '@/lib/plans';
import AdminUserProfile from '@/components/AdminUserProfile';
import AdminActivity from '@/components/AdminActivity';
import AdminAiFailures from '@/components/AdminAiFailures';
import AdminBrokeragePilots from '@/components/AdminBrokeragePilots';
import { isFeatureOnClient } from '@/lib/features';
import { AdminAgentsTab, AdminBrokeragesTab, type AdminAgentRow, type AdminBrokerageRow, type AdminRosterRow } from '@/components/AdminAccountTabs';

interface AgentAccount {
  id: string;
  email: string;
  created_at: string;
  last_sign_in_at: string | null;
  suspended: boolean;
  deals: number;
  workspace?: boolean;
  workspace_trial_ends_at?: string | null;
}

interface AgentProfile {
  id: string;
  name: string | null;
  email: string | null;
}

interface TCUser {
  id: string;
  email: string;
  is_admin: boolean;
  plan?: string;
  /** Set when this owner has a brokerage account: 'basic' (Brokerage) or 'pro' (Brokerage Pro). */
  brokerage_tier?: 'basic' | 'pro' | null;
  brokerage_status?: string | null;
  created_at: string;
  last_sign_in_at?: string | null;
  last_active_at?: string | null;
  last_active_what?: string | null;
  suspended?: boolean;
  /** 'agent' for a self-serve agent account (or an admin-granted workspace); 'tc' otherwise. */
  account_type?: 'agent' | 'tc';
  /** An admin's review flag, with a short note. */
  flag?: { note: string; at: string | null } | null;
  trial?: { applies: boolean; expired: boolean; trialEndsAt: string | null } | null;
  // A paid plan given for free until a date: after it, payment is needed. Null = no end date.
  comp?: { expired: boolean; endsAt: string | null } | null;
  subscription_status?: string | null;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  current_period_end?: string | null;
  agents_count?: number;
  active_transactions?: number;
  closed_transactions?: number;
  revenue_collected?: number;
  stripe_connect?: string | null;
  payment_preference?: string | null;
  ai_reads?: number;
  ai_reads_30d?: number;
  ai_tokens?: number;
  ai_last_used?: string | null;
  agent_profiles?: AgentProfile[];
  portal_agents?: AgentAccount[];
  /** Set for a brokerage owner: seats, pilot and roster. */
  brokerage?: { extra_seats: number; pilot_ends_on: string | null; converted_on: string | null; seats_joined: number; seats_invited: number; open_deals: number; closed_deals: number; roster: AdminRosterRow[] } | null;
  /** The brokerage owner this agent is on the roster of. */
  member_of?: string | null;
  own_open_deals?: number;
  own_closed_deals?: number;
}

interface WorkspaceAgent extends AgentAccount {
  plan: string;
  member_of: string | null;
  open_deals: number;
  closed_deals: number;
}

const SUBSCRIPTION_BADGE_STYLES: Record<string, string> = {
  active: 'bg-green-900/30 text-green-300',
  trialing: 'bg-blue-900/30 text-blue-300',
  past_due: 'bg-amber-900/30 text-amber-300',
  canceled: 'bg-red-900/30 text-red-300',
  unpaid: 'bg-red-900/30 text-red-300',
  incomplete: 'bg-amber-900/30 text-amber-300',
  incomplete_expired: 'bg-red-900/30 text-red-300',
};

export default function AdminPage() {
  const router = useRouter();
  const [users, setUsers] = useState<TCUser[]>([]);
  const [unlinkedAgents, setUnlinkedAgents] = useState<AgentAccount[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [profileOpen, setProfileOpen] = useState<string | null>(null);
  const [workspaceAgents, setWorkspaceAgents] = useState<WorkspaceAgent[]>([]);
  const [tab, setTab] = useState<'tcs' | 'agents' | 'brokerages' | 'activity' | 'ai'>('tcs');
  const [userFilter, setUserFilter] = useState<'all' | 'flagged'>('all');
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    checkAdminAccess();
  }, []);

  const checkAdminAccess = async () => {
    try {
      const response = await authFetch('/api/auth/me');
      if (response.ok) {
        const user = await response.json();
        if (user.is_admin) {
          setIsAdmin(true);
          fetchAllUsers();
        } else {
          router.push('/dashboard');
        }
      } else {
        router.push('/auth');
      }
    } catch (error) {
      console.error('Error checking admin access:', error);
      router.push('/auth');
    }
  };

  const fetchAllUsers = async () => {
    try {
      const response = await authFetch('/api/admin/users');
      if (response.ok) {
        const data = await response.json();
        setUsers(Array.isArray(data) ? data : data.users || []);
        setUnlinkedAgents(Array.isArray(data) ? [] : data.unlinkedAgents || []);
        setWorkspaceAgents(Array.isArray(data) ? [] : data.workspaceAgents || []);
      }
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error fetching users:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFlagToggle = async (user: TCUser) => {
    const flagging = !user.flag;
    let note = '';
    if (flagging) {
      const answer = window.prompt(`Flag ${user.email} for review. Add a short note (what to look at):`, '');
      if (answer === null) return;
      note = answer.trim();
    }
    setActionLoadingId(user.id);
    setActionError(null);
    try {
      const response = await authFetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_flag', flagged: flagging, note }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to update the flag');
      setUsers(prev => prev.map(u => (u.id === user.id ? { ...u, flag: data.flag } : u)));
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Failed to update the flag');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleSuspendToggle = async (user: { id: string; email: string; suspended?: boolean }) => {
    const action = user.suspended ? 'reactivate' : 'suspend';
    if (action === 'suspend' && !window.confirm(`Suspend ${user.email}? They will not be able to sign in until reactivated.`)) {
      return;
    }
    setActionError(null);
    setActionLoadingId(user.id);
    try {
      const response = await authFetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'Failed to update user');
      }
      const markSuspended = <T extends { id: string; suspended?: boolean }>(list: T[]) =>
        list.map(u => (u.id === user.id ? { ...u, suspended: data.suspended } : u));
      setUsers(prev =>
        markSuspended(prev).map(u => ({ ...u, portal_agents: u.portal_agents ? markSuspended(u.portal_agents) : u.portal_agents }))
      );
      setUnlinkedAgents(prev => markSuspended(prev));
      setWorkspaceAgents(prev => markSuspended(prev));
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error updating suspension state:', error);
      setActionError(error instanceof Error ? error.message : 'Failed to update user');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Gives an agent login (or removes) a workspace of their own. Admin-granted only for now.
  const handleWorkspaceToggle = async (agent: AgentAccount) => {
    const enable = !agent.workspace;
    const question = enable
      ? `Give ${agent.email} their own agent workspace?\n\nThey will be able to create their own transactions, checklists, documents and client portals, and they start a 14-day trial. They keep working the deals coordinators added them to.`
      : `Remove the agent workspace from ${agent.email}?\n\nThey go back to a free portal login. They keep access to deals they were added to; their own transactions stay in their account but they can no longer open or change them.`;
    if (!window.confirm(question)) return;
    setActionError(null);
    setActionLoadingId(agent.id);
    try {
      const response = await authFetch(`/api/admin/users/${agent.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_agent_workspace', enabled: enable }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Failed to update the agent workspace');
      const mark = <T extends { id: string }>(list: T[]) =>
        list.map(u => (u.id === agent.id ? { ...u, workspace: data.workspace, workspace_trial_ends_at: data.trialEndsAt } : u));
      setUsers(prev => prev.map(u => ({ ...u, portal_agents: u.portal_agents ? mark(u.portal_agents) : u.portal_agents })));
      setUnlinkedAgents(prev => mark(prev));
      setWorkspaceAgents(prev => mark(prev));
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error updating agent workspace:', error);
      setActionError(error instanceof Error ? error.message : 'Failed to update the agent workspace');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Set, change or clear "free until" on a Pro or Team account. Blank = no end date (free until you change it).
  const saveCompEnd = async (user: TCUser, compEndsAt: string | null) => {
    setActionError(null);
    setActionLoadingId(user.id);
    try {
      const response = await authFetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_comp_end', compEndsAt }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Failed to update the free-until date');
      setUsers(prev => prev.map(u => (u.id === user.id ? { ...u, comp: data.comp } : u)));
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error updating comp end:', error);
      setActionError(error instanceof Error ? error.message : 'Failed to update the free-until date');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleCompEdit = async (user: TCUser) => {
    const current = user.comp?.endsAt ? new Date(user.comp.endsAt).toISOString().slice(0, 10) : '';
    const typed = window.prompt(
      `${getPlan(user.plan).name} is free for ${user.email} until (YYYY-MM-DD).\n\nAfter that date they must add payment to keep creating and editing. Leave blank for no end date.`,
      current
    );
    if (typed === null) return;
    const trimmed = typed.trim();
    let compEndsAt: string | null = null;
    if (trimmed) {
      const parsed = new Date(`${trimmed}T23:59:59`);
      if (Number.isNaN(parsed.getTime())) {
        setActionError('Enter the date as YYYY-MM-DD');
        return;
      }
      compEndsAt = parsed.toISOString();
    }
    await saveCompEnd(user, compEndsAt);
  };

  // Brokerage and Brokerage Pro are plans of their own here. They are recorded by hand (nothing is charged), per brokerage account.
  const handleBrokerageChange = async (user: TCUser, tier: 'basic' | 'pro') => {
    if (user.brokerage_tier === tier) return;
    const label = tier === 'pro' ? 'Brokerage Pro' : 'Brokerage';
    if (!window.confirm(`Put ${user.email} on ${label}?${user.brokerage_tier ? '' : '\n\nThey have no brokerage account yet, so a 30-day pilot at this level starts.'}\n\nThis only records the plan in Relay. Nothing is charged.`)) return;
    setActionError(null);
    setActionLoadingId(user.id);
    try {
      const response = await authFetch(`/api/admin/brokerages/${user.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_tier', tier }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Failed to change the brokerage plan');
      setUsers(prev => prev.map(u => (u.id === user.id ? { ...u, brokerage_tier: tier, brokerage_status: data.status ?? u.brokerage_status } : u)));
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setActionError(error instanceof Error ? error.message : 'Failed to change the brokerage plan');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handlePlanChange = async (user: TCUser, newPlan: string) => {
    if (newPlan === 'brokerage_basic' || newPlan === 'brokerage_pro') {
      void handleBrokerageChange(user, newPlan === 'brokerage_pro' ? 'pro' : 'basic');
      return;
    }
    if (newPlan === (user.plan || 'starter')) return;
    const billingNote = user.stripe_subscription_id
      ? '\n\nNote: this user has a live Stripe subscription. Changing the plan here does NOT change or cancel their billing.'
      : '';
    if (!window.confirm(`Change ${user.email} from ${getPlan(user.plan).name} to ${getPlan(newPlan).name}?${billingNote}`)) {
      return;
    }
    // Upgrading by hand: optionally free only until a date, then payment is needed (default 30 days from today).
    let compEndsAt: string | null = null;
    if (newPlan !== 'starter') {
      const d = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      const suggested = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const typed = window.prompt(
        `${getPlan(newPlan).name} is free for ${user.email} until (YYYY-MM-DD).\n\nAfter that date they must add payment to keep creating and editing. Leave blank for no end date.`,
        suggested
      );
      if (typed === null) return;
      const trimmed = typed.trim();
      if (trimmed) {
        const parsed = new Date(`${trimmed}T23:59:59`);
        if (Number.isNaN(parsed.getTime())) {
          setActionError('Enter the date as YYYY-MM-DD');
          return;
        }
        compEndsAt = parsed.toISOString();
      }
    }
    setActionError(null);
    setActionLoadingId(user.id);
    try {
      const response = await authFetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_plan', plan: newPlan, compEndsAt }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'Failed to change plan');
      }
      setUsers(prev => prev.map(u => (u.id === user.id ? { ...u, plan: data.plan, comp: data.comp ?? null } : u)));
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error changing plan:', error);
      setActionError(error instanceof Error ? error.message : 'Failed to change plan');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Sets the trial end date by hand (testing the post-trial paywall, or
  // extending a trial). Blank = reset to the normal 30-day clock.
  const handleTrialEdit = async (user: TCUser) => {
    const current = user.trial?.trialEndsAt ? new Date(user.trial.trialEndsAt).toISOString().slice(0, 10) : '';
    const typed = window.prompt(
      `Trial end date for ${user.email} (YYYY-MM-DD).\n\nUse a past date to test what happens after the trial ends, or a future date to extend it. Leave blank to reset to the normal 30 days from signup.`,
      current
    );
    if (typed === null) return;
    const trimmed = typed.trim();
    let trialEndsAt: string | null = null;
    if (trimmed) {
      const parsed = new Date(`${trimmed}T23:59:59`);
      if (Number.isNaN(parsed.getTime())) {
        setActionError('Enter the date as YYYY-MM-DD');
        return;
      }
      trialEndsAt = parsed.toISOString();
    }
    setActionError(null);
    setActionLoadingId(user.id);
    try {
      const response = await authFetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_trial_end', trialEndsAt }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'Failed to update trial');
      }
      setUsers(prev => prev.map(u => (u.id === user.id ? { ...u, trial: data.trial } : u)));
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error updating trial:', error);
      setActionError(error instanceof Error ? error.message : 'Failed to update trial');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDelete = async (user: { id: string; email: string }) => {
    const typed = window.prompt(
      `PERMANENTLY delete ${user.email} and ALL of their data (deals, documents, agents, invoices, subscription)? This cannot be undone.\n\nType their email to confirm:`
    );
    if (typed === null) return;
    setActionError(null);
    setActionLoadingId(user.id);
    try {
      const response = await authFetch(`/api/admin/users/${user.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmEmail: typed }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'Failed to delete user');
      }
      setUsers(prev =>
        prev
          .filter(u => u.id !== user.id)
          .map(u => ({ ...u, portal_agents: u.portal_agents?.filter(a => a.id !== user.id) }))
      );
      setUnlinkedAgents(prev => prev.filter(a => a.id !== user.id));
      setWorkspaceAgents(prev => prev.filter(a => a.id !== user.id));
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error deleting user:', error);
      setActionError(error instanceof Error ? error.message : 'Failed to delete user');
    } finally {
      setActionLoadingId(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="p-4 md:p-8">
        <div className="text-center">
          <p className="text-red-400">Access Denied</p>
        </div>
      </div>
    );
  }

  // Every account belongs to one tab: brokerage owners, self-serve agents (plus agents with a workspace), and coordinators.
  const isBrokerageOwner = (u: TCUser) => !!u.brokerage || u.plan === 'brokerage';
  const tcUsers = users.filter(u => !isBrokerageOwner(u) && u.account_type !== 'agent');
  const agentRows: AdminAgentRow[] = [
    ...users.filter(u => !isBrokerageOwner(u) && u.account_type === 'agent').map((u): AdminAgentRow => ({
      id: u.id, email: u.email, source: u.member_of ? 'brokerage' : 'self_serve', plan: u.plan || 'starter', created_at: u.created_at,
      last_active_at: u.last_active_at || u.last_sign_in_at || null, last_active_what: u.last_active_what, suspended: !!u.suspended, flag: u.flag,
      open_deals: u.own_open_deals || 0, closed_deals: u.own_closed_deals || 0, member_of: u.member_of ?? null, trial: u.trial,
      subscription_status: u.subscription_status, ai_reads: u.ai_reads, isAccount: true,
    })),
    ...workspaceAgents.map((a): AdminAgentRow => ({
      id: a.id, email: a.email, source: a.member_of ? 'brokerage' : 'granted', plan: a.plan, created_at: a.created_at,
      last_active_at: a.last_sign_in_at, suspended: a.suspended, open_deals: a.open_deals, closed_deals: a.closed_deals, member_of: a.member_of,
      workspace_trial_ends_at: a.workspace_trial_ends_at, isAccount: false,
    })),
  ];
  const brokerageRows: AdminBrokerageRow[] = users.filter(isBrokerageOwner).map((u): AdminBrokerageRow => ({
    id: u.id, email: u.email, tier: u.brokerage_tier === 'pro' ? 'pro' : 'basic', status: u.brokerage_status ?? null, plan: u.plan || 'starter',
    created_at: u.created_at, last_active_at: u.last_active_at || u.last_sign_in_at || null, suspended: !!u.suspended, flag: u.flag,
    subscription_status: u.subscription_status, pilot_ends_on: u.brokerage?.pilot_ends_on ?? null, converted_on: u.brokerage?.converted_on ?? null,
    extra_seats: u.brokerage?.extra_seats ?? 0, seats_joined: u.brokerage?.seats_joined ?? 0, seats_invited: u.brokerage?.seats_invited ?? 0,
    open_deals: u.brokerage?.open_deals ?? 0, closed_deals: u.brokerage?.closed_deals ?? 0, roster: u.brokerage?.roster ?? [],
  }));
  const accountActions = {
    busyId: actionLoadingId,
    onSuspend: handleSuspendToggle,
    onDelete: handleDelete,
    onFlag: (id: string) => { const u = users.find(x => x.id === id); if (u) void handleFlagToggle(u); },
  };

  if (loading) {
    return (
      <div className="p-4 md:p-8">
        <div className="flex items-center justify-center py-24">
          <div className="text-center">
            <div className="w-12 h-12 rounded-full border-4 border-slate-600 border-t-blue-400 animate-spin mx-auto mb-4" />
            <p className="text-slate-400">Loading...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8">
      <div className="mb-8">
        <h1 className="text-2xl md:text-3xl font-display font-semibold text-slate-100 mb-1">Admin Panel</h1>
        <p className="text-slate-400">Manage transaction coordinators, agents and brokerages</p>
      </div>

      <div className="flex gap-2 mb-6 border-b border-slate-700">
        {(['tcs', 'agents', 'brokerages', 'activity', 'ai'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`px-4 py-2 text-sm font-semibold -mb-px border-b-2 transition ${tab === t ? 'border-blue-400 text-blue-300' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>
            {t === 'tcs' ? `TCs (${tcUsers.length})` : t === 'agents' ? `Agents (${agentRows.length})` : t === 'brokerages' ? `Brokerages (${brokerageRows.length})` : t === 'activity' ? 'Activity' : 'AI reads'}
          </button>
        ))}
      </div>

      {tab === 'ai' ? (
        <AdminAiFailures />
      ) : tab === 'activity' ? (
        <AdminActivity />
      ) : tab === 'agents' ? (
        <>
          {actionError && <div className="mb-4 px-4 py-3 rounded-lg bg-red-900/30 border border-red-700/50 text-red-300 text-sm">{actionError}</div>}
          <AdminAgentsTab rows={agentRows} actions={accountActions} onPlanChange={(id, plan) => { const u = users.find(x => x.id === id); if (u) void handlePlanChange(u, plan); }} />
          {workspaceAgents.length > 0 && (
            <div className="mt-8">
              <h2 className="text-lg font-semibold text-slate-100 mb-1">Agent workspaces</h2>
              <p className="text-sm text-slate-400 mb-3">Give or remove an agent's own workspace.</p>
              <div className="space-y-1.5">
                {workspaceAgents.map(agent => (
                  <AgentRow key={agent.id} agent={agent} busy={actionLoadingId === agent.id} onSuspend={() => handleSuspendToggle(agent)} onWorkspace={() => handleWorkspaceToggle(agent)} onDelete={() => handleDelete(agent)} />
                ))}
              </div>
            </div>
          )}
          {unlinkedAgents.length > 0 && (
            <div className="mt-8">
              <h2 className="text-lg font-semibold text-slate-100 mb-1">Portal logins not on any deal</h2>
              <p className="text-sm text-slate-400 mb-3">Agent logins created by a coordinator's invite that are not on a deal right now. Give one a workspace to turn it into an agent account.</p>
              <div className="space-y-1.5">
                {unlinkedAgents.map(agent => (
                  <AgentRow key={agent.id} agent={agent} busy={actionLoadingId === agent.id} onSuspend={() => handleSuspendToggle(agent)} onWorkspace={() => handleWorkspaceToggle(agent)} onDelete={() => handleDelete(agent)} />
                ))}
              </div>
            </div>
          )}
        </>
      ) : tab === 'brokerages' ? (
        <>
          {actionError && <div className="mb-4 px-4 py-3 rounded-lg bg-red-900/30 border border-red-700/50 text-red-300 text-sm">{actionError}</div>}
          {isFeatureOnClient('brokerage') && <AdminBrokeragePilots />}
          <div className="mt-6">
            <AdminBrokeragesTab rows={brokerageRows} actions={accountActions} onTierChange={(id, tier) => { const u = users.find(x => x.id === id); if (u) void handleBrokerageChange(u, tier); }} />
          </div>
        </>
      ) : (
        <>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <div className="bg-gradient-to-br from-slate-700 to-slate-800 border border-slate-600 rounded-lg p-6">
          <div className="text-sm text-slate-400 mb-2">Coordinators</div>
          <div className="text-3xl font-bold text-blue-400">{tcUsers.length}</div>
        </div>

        <div className="bg-gradient-to-br from-slate-700 to-slate-800 border border-slate-600 rounded-lg p-6">
          <div className="text-sm text-slate-400 mb-2">Admin Users</div>
          <div className="text-3xl font-bold text-purple-400">
            {tcUsers.filter(u => u.is_admin).length}
          </div>
        </div>

        <div className="bg-gradient-to-br from-slate-700 to-slate-800 border border-slate-600 rounded-lg p-6">
          <div className="text-sm text-slate-400 mb-2">Agents invited by coordinators</div>
          <div className="text-3xl font-bold text-green-400">
            {tcUsers.reduce((sum, u) => sum + (u.portal_agents?.length || 0), 0) + unlinkedAgents.length}
          </div>
        </div>

        <div className="bg-gradient-to-br from-slate-700 to-slate-800 border border-slate-600 rounded-lg p-6">
          <div className="text-sm text-slate-400 mb-2">Invoices collected by coordinators</div>
          <div className="text-3xl font-bold text-green-400">
            ${tcUsers.reduce((sum, u) => sum + (u.revenue_collected || 0), 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </div>
        </div>
      </div>

      {actionError && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-red-900/30 border border-red-700/50 text-red-300 text-sm">
          {actionError}
        </div>
      )}

      {/* Users Table */}
      <div className="bg-gradient-to-br from-slate-700 to-slate-800 border border-slate-600 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <div className="flex flex-wrap items-center gap-2 px-6 py-3 border-b border-slate-600">
            {([
              ['all', `All coordinators (${tcUsers.length})`],
              ['flagged', `Flagged (${tcUsers.filter(u => u.flag).length})`],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setUserFilter(id)}
                aria-pressed={userFilter === id}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${userFilter === id ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-600 bg-slate-800/50">
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">Email</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">Role</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">Plan</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">Subscription</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">Trial</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">Joined</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">Last Active</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">Agents</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">Active</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">Closed</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">Revenue</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300" title="Stripe Connect: whether this coordinator can take card payments from agents">Stripe</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300" title="AI document reads: contracts, listing agreements and offer packages">AI reads</th>
                <th className="px-6 py-4 text-left text-sm font-semibold text-slate-300">Actions</th>
              </tr>
            </thead>
            <tbody>
              {tcUsers.filter(u => userFilter === 'flagged' ? !!u.flag : true).map(user => {
                const agentCount = (user.portal_agents?.length || 0) + (user.agent_profiles?.length || 0);
                const isOpen = !!expanded[user.id];
                return (
                <Fragment key={user.id}>
                <tr className="border-b border-slate-600 hover:bg-slate-700/50 transition">
                  <td className="px-6 py-4 text-slate-300">
                    <div className="flex items-center gap-2">
                      {agentCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => setExpanded(prev => ({ ...prev, [user.id]: !prev[user.id] }))}
                          aria-expanded={isOpen}
                          aria-label={`${isOpen ? 'Hide' : 'Show'} agents for ${user.email}`}
                          className="shrink-0 w-5 h-5 flex items-center justify-center rounded text-slate-400 hover:text-slate-100 hover:bg-slate-600 transition"
                        >
                          <svg className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-90' : ''}`} fill="currentColor" viewBox="0 0 20 20">
                            <path d="M7 4l8 6-8 6V4z" />
                          </svg>
                        </button>
                      ) : (
                        <span className="w-5 shrink-0" />
                      )}
                      <button type="button" onClick={() => setProfileOpen(profileOpen === user.id ? null : user.id)} className="text-left text-blue-300 hover:text-blue-200 underline-offset-2 hover:underline" title="Show everything about this account">{user.email}</button>
                    </div>
                    {user.suspended && (
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-900/30 text-red-300">
                        Suspended
                      </span>
                    )}
                    {user.account_type === 'agent' && (
                      <span className="inline-block mt-1 ml-1 px-2 py-0.5 rounded-full text-xs font-medium bg-teal-900/30 text-teal-300">Agent account</span>
                    )}
                    {user.flag && (
                      <span className="inline-block mt-1 ml-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-900/40 text-amber-300" title={user.flag.note || 'Flagged for review'}>
                        Flagged{user.flag.note ? `: ${user.flag.note.length > 40 ? `${user.flag.note.slice(0, 39)}…` : user.flag.note}` : ''}
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                      user.is_admin
                        ? 'bg-purple-900/30 text-purple-300'
                        : 'bg-blue-900/30 text-blue-300'
                    }`}>
                      {user.is_admin ? 'Admin' : 'User'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-slate-300 text-sm">
                    <select
                      value={user.brokerage_tier && user.brokerage_status !== 'terminated' ? (user.brokerage_tier === 'pro' ? 'brokerage_pro' : 'brokerage_basic') : user.plan || 'starter'}
                      onChange={(e) => handlePlanChange(user, e.target.value)}
                      disabled={actionLoadingId === user.id}
                      aria-label={`Plan for ${user.email}`}
                      className="bg-slate-700 border border-slate-600 rounded-md px-2 py-1 text-sm text-slate-100 disabled:opacity-50"
                    >
                      {(user.account_type === 'agent' && user.plan !== 'team' && user.plan !== 'brokerage' ? (['starter', 'pro'] as const) : (['starter', 'pro', 'team', ...(user.plan === 'brokerage' ? (['brokerage'] as const) : [])] as const)).map((id) => (
                        <option key={id} value={id}>
                          {user.account_type === 'agent' && (id === 'starter' || id === 'pro') ? `Agent ${getPlan(id).name}` : getPlan(id).name}
                        </option>
                      ))}
                      <option value="brokerage_basic">Brokerage</option>
                      <option value="brokerage_pro">Brokerage Pro</option>
                    </select>
                    {user.brokerage_tier && user.brokerage_status && (
                      <span className="block mt-1 text-xs text-slate-500">{user.brokerage_status.replace(/_/g, ' ')}{user.plan && user.plan !== 'starter' ? ` · own plan ${getPlan(user.plan).name}` : ''}</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm">
                    {user.subscription_status ? (
                      <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                        SUBSCRIPTION_BADGE_STYLES[user.subscription_status] || 'bg-slate-700 text-slate-300'
                      }`}>
                        {user.subscription_status.replace(/_/g, ' ')}
                      </span>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-sm">
                    {user.trial?.applies ? (
                      <span className={user.trial.expired ? 'text-red-400' : 'text-slate-300'}>
                        {user.trial.expired ? 'Expired' : 'Active'}
                        {user.trial.trialEndsAt && (
                          <span className="block text-slate-500 text-xs">
                            {user.trial.expired ? 'ended' : 'ends'} {new Date(user.trial.trialEndsAt).toLocaleDateString()}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                    {(user.plan || 'starter') !== 'starter' && user.comp && (
                      <span className={`block text-xs ${user.comp.expired ? 'text-red-400' : 'text-emerald-300'}`}>
                        {user.comp.expired ? 'Free period ended' : 'Free until'} {user.comp.endsAt ? new Date(user.comp.endsAt).toLocaleDateString() : ''}
                      </span>
                    )}
                    {(user.plan || 'starter') !== 'starter' && (
                      <button
                        type="button"
                        onClick={() => handleCompEdit(user)}
                        disabled={actionLoadingId === user.id}
                        className="mt-1 block text-xs text-blue-400 hover:text-blue-300 disabled:opacity-50"
                      >
                        {user.comp ? 'Change free-until date' : 'Set free-until date'}
                      </button>
                    )}
                    {(user.plan || 'starter') === 'starter' && (
                      <button
                        type="button"
                        onClick={() => handleTrialEdit(user)}
                        disabled={actionLoadingId === user.id}
                        className="mt-1 block text-xs text-blue-400 hover:text-blue-300 disabled:opacity-50"
                      >
                        Set trial end
                      </button>
                    )}
                  </td>
                  <td className="px-6 py-4 text-slate-400 text-sm">
                    {new Date(user.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 text-slate-400 text-sm">
                    {user.last_active_at || user.last_sign_in_at ? new Date((user.last_active_at || user.last_sign_in_at) as string).toLocaleDateString() : 'Never'}
                    {user.last_active_what && <span className="block text-xs text-slate-500">{user.last_active_what}</span>}
                  </td>
                  <td className="px-6 py-4 text-slate-300">{user.agents_count || 0}</td>
                  <td className="px-6 py-4 text-slate-300">{user.active_transactions || 0}</td>
                  <td className="px-6 py-4 text-slate-300">{user.closed_transactions || 0}</td>
                  <td className="px-6 py-4 text-slate-300">
                    ${(user.revenue_collected || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </td>
                  <td className="px-6 py-4 text-sm">
                    {user.stripe_connect === 'approved' ? (
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-900/30 text-green-300">Connected</span>
                    ) : user.stripe_connect ? (
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-900/30 text-amber-300" title="Started Stripe setup but has not finished it">Setup unfinished</span>
                    ) : (
                      <span className="text-slate-500">Not connected</span>
                    )}
                    {user.payment_preference === 'manual' && !user.stripe_connect && <span className="block text-xs text-slate-500">Chose manual payments</span>}
                  </td>
                  <td
                    className="px-6 py-4 text-slate-300"
                    title={
                      user.ai_reads
                        ? `${user.ai_reads_30d || 0} in the last 30 days · about ${(user.ai_tokens || 0).toLocaleString()} tokens in total · last used ${user.ai_last_used ? new Date(user.ai_last_used).toLocaleString() : 'unknown'}`
                        : 'No AI reads recorded'
                    }
                  >
                    {user.ai_reads || 0}
                    {!!user.ai_reads && <span className="block text-xs text-slate-500">{user.ai_reads_30d || 0} in 30d</span>}
                  </td>
                  <td className="px-6 py-4">
                    {user.is_admin ? (
                      <span className="text-slate-600 text-xs">—</span>
                    ) : (
                      <button
                        onClick={() => handleSuspendToggle(user)}
                        disabled={actionLoadingId === user.id}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition disabled:opacity-50 disabled:cursor-not-allowed ${
                          user.suspended
                            ? 'bg-green-900/30 text-green-300 hover:bg-green-900/50'
                            : 'bg-red-900/30 text-red-300 hover:bg-red-900/50'
                        }`}
                      >
                        {actionLoadingId === user.id ? 'Working…' : user.suspended ? 'Reactivate' : 'Suspend'}
                      </button>
                    )}
                    {!user.is_admin && (
                      <button
                        onClick={() => handleFlagToggle(user)}
                        disabled={actionLoadingId === user.id}
                        className="ml-2 px-3 py-1.5 rounded-md text-xs font-medium transition disabled:opacity-50 bg-amber-900/30 text-amber-300 hover:bg-amber-900/50"
                      >
                        {user.flag ? 'Unflag' : 'Flag'}
                      </button>
                    )}
                    {!user.is_admin && (
                      <button
                        onClick={() => handleDelete(user)}
                        disabled={actionLoadingId === user.id}
                        className="ml-2 px-3 py-1.5 rounded-md text-xs font-medium transition bg-slate-700/60 text-slate-300 hover:bg-red-900/50 hover:text-red-200 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
                {isOpen && (
                  <tr className="border-b border-slate-600 bg-slate-800/60">
                    <td colSpan={14} className="px-6 py-4">
                      <div className="ml-7 space-y-4">
                        <div>
                          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                            Agent logins ({user.portal_agents?.length || 0})
                          </p>
                          {(user.portal_agents?.length || 0) === 0 ? (
                            <p className="text-sm text-slate-500">No agents have accepted a portal invite from this user.</p>
                          ) : (
                            <div className="space-y-1.5">
                              {user.portal_agents!.map(agent => (
                                <AgentRow
                                  key={agent.id}
                                  agent={agent}
                                  busy={actionLoadingId === agent.id}
                                  onSuspend={() => handleSuspendToggle(agent)}
                                  onWorkspace={() => handleWorkspaceToggle(agent)}
                                  onDelete={() => handleDelete(agent)}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                            Agent profiles ({user.agent_profiles?.length || 0})
                          </p>
                          {(user.agent_profiles?.length || 0) === 0 ? (
                            <p className="text-sm text-slate-500">No agent profiles yet.</p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {user.agent_profiles!.map(profile => (
                                <span key={profile.id} className="px-3 py-1.5 rounded-lg bg-slate-700/50 border border-slate-600 text-sm text-slate-300">
                                  {profile.name || 'Unnamed'}
                                  {profile.email ? <span className="text-slate-500"> · {profile.email}</span> : null}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
                {profileOpen === user.id && (
                  <tr className="bg-slate-900/40 border-b border-slate-600"><td colSpan={14} className="px-6 py-5"><AdminUserProfile userId={user.id} /></td></tr>
                )}
                </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

        </>
      )}
    </div>
  );
}

function AgentRow({
  agent,
  busy,
  onSuspend,
  onWorkspace,
  onDelete,
}: {
  agent: AgentAccount;
  busy: boolean;
  onSuspend: () => void;
  onWorkspace: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-700/40 border border-slate-600 rounded-lg">
      <div className="min-w-0">
        <p className="text-sm text-slate-100 truncate">
          {agent.email}
          {agent.suspended && (
            <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium bg-red-900/30 text-red-300">Suspended</span>
          )}
          {agent.workspace && (
            <span
              className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-900/30 text-blue-300"
              title={agent.workspace_trial_ends_at ? `Trial ends ${new Date(agent.workspace_trial_ends_at).toLocaleDateString()}` : undefined}
            >
              Agent workspace
            </span>
          )}
        </p>
        <p className="text-xs text-slate-500">
          {agent.deals > 0 ? `${agent.deals} deal${agent.deals === 1 ? '' : 's'} · ` : ''}
          joined {new Date(agent.created_at).toLocaleDateString()} · last active{' '}
          {agent.last_sign_in_at ? new Date(agent.last_sign_in_at).toLocaleDateString() : 'never'}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={onWorkspace}
          disabled={busy}
          className={`px-3 py-1.5 rounded-md text-xs font-medium transition disabled:opacity-50 disabled:cursor-not-allowed ${
            agent.workspace
              ? 'bg-slate-700/60 text-slate-300 hover:bg-slate-600/60'
              : 'bg-blue-900/30 text-blue-300 hover:bg-blue-900/50'
          }`}
        >
          {agent.workspace ? 'Remove workspace' : 'Give workspace'}
        </button>
        <button
          onClick={onSuspend}
          disabled={busy}
          className={`px-3 py-1.5 rounded-md text-xs font-medium transition disabled:opacity-50 disabled:cursor-not-allowed ${
            agent.suspended
              ? 'bg-green-900/30 text-green-300 hover:bg-green-900/50'
              : 'bg-red-900/30 text-red-300 hover:bg-red-900/50'
          }`}
        >
          {busy ? 'Working…' : agent.suspended ? 'Reactivate' : 'Suspend'}
        </button>
        <button
          onClick={onDelete}
          disabled={busy}
          className="px-3 py-1.5 rounded-md text-xs font-medium transition bg-slate-700/60 text-slate-300 hover:bg-red-900/50 hover:text-red-200 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Delete
        </button>
      </div>
    </div>
  );
}
