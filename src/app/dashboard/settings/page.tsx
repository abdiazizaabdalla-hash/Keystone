'use client';

import { isManagedBrand } from '@/lib/brand';
import LogoSettingsCard from '@/components/LogoSettingsCard';
import MoneyInput from '@/components/MoneyInput';
import { readPersona } from '@/lib/persona';
import { useBrokerageOwner, useTeamOwner } from '@/lib/useBrokerageOwner';
import { isFeatureOnClient } from '@/lib/features';
import { useAgentAccess } from '@/lib/useAgentAccess';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import AutomationSettingsCard from '@/components/AutomationSettingsCard';
import DealWorkflowCard from '@/components/DealWorkflowCard';
import IntegrationsCard from '@/components/IntegrationsCard';
import ConnectedAccountsCard from '@/components/ConnectedAccountsCard';
import AppInstallCard from '@/components/AppInstallCard';
import { authFetch, AuthRequiredError } from '@/lib/authClient';
import { DueDateSpec, normalizeDueDateSpec } from '@/lib/dueDates';
import { TASK_TEMPLATE } from '@/lib/transactionStages';
import DueDateControl from '@/components/DueDateControl';
import CalendarConnectCard from '@/components/CalendarConnectCard';
import QuickBooksConnectCard from '@/components/QuickBooksConnectCard';

type SettingsTab = 'profile' | 'payments' | 'workflow' | 'connections';

// Which tab holds each deep-linkable section (hashes used by links elsewhere in the app).
const HASH_TAB: Record<string, SettingsTab> = {
  'getting-paid': 'payments',
  'due-date-workflow': 'workflow',
  'checklist-templates': 'workflow',
  app: 'profile',
  integrations: 'connections',
  quickbooks: 'connections',
  'calendar-settings': 'connections',
};

function initialTab(params: URLSearchParams): SettingsTab {
  if (params.get('stripe')) return 'payments';
  if (params.get('slack') || params.get('googleCalendar') || params.get('quickbooks')) return 'connections';
  const t = params.get('tab');
  if (t === 'profile' || t === 'payments' || t === 'workflow' || t === 'connections') return t;
  if (typeof window !== 'undefined') {
    const h = window.location.hash.replace('#', '');
    if (HASH_TAB[h]) return HASH_TAB[h];
  }
  return 'profile';
}

const TAB_INFO: { id: SettingsTab; label: string; hint: string; icon: string }[] = [
  { id: 'profile', label: 'Profile', hint: 'Name and branding', icon: 'M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z' },
  { id: 'payments', label: 'Payments', hint: 'Fees, invoices, getting paid', icon: 'M4 4a2 2 0 00-2 2v1h16V6a2 2 0 00-2-2H4zm14 6H2v4a2 2 0 002 2h12a2 2 0 002-2v-4z' },
  { id: 'workflow', label: 'Workflow', hint: 'Due dates, checklists, automation', icon: 'M3 4h14v2H3V4zm0 5h14v2H3V9zm0 5h9v2H3v-2z' },
  { id: 'connections', label: 'Connections', hint: 'Slack, QuickBooks, calendar', icon: 'M12.586 4.586a2 2 0 112.828 2.828l-3 3a2 2 0 01-2.828 0 1 1 0 00-1.414 1.414 4 4 0 005.656 0l3-3a4 4 0 00-5.656-5.656l-1.5 1.5a1 1 0 101.414 1.414l1.5-1.5zm-5 5a2 2 0 012.828 0 1 1 0 101.414-1.414 4 4 0 00-5.656 0l-3 3a4 4 0 105.656 5.656l1.5-1.5a1 1 0 10-1.414-1.414l-1.5 1.5a2 2 0 11-2.828-2.828l3-3z' },
];

function SettingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const stripeReturnStatus = searchParams.get('stripe');
  const [tabRaw, setTab] = useState<SettingsTab>(() => initialTab(searchParams));
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [fullName, setFullName] = useState('');
  const [defaultFlatFee, setDefaultFlatFee] = useState('400');
  const [defaultListingFee, setDefaultListingFee] = useState('');
  const [invoiceDueDays, setInvoiceDueDays] = useState('30');

  // Due-date workflow: whether new transactions get auto-calculated
  // checklist due dates at all, and this TC's own per-step rule for each
  // Baseline step (set up during onboarding, editable here anytime). A
  // separate save action from the main "Save Settings" button below,
  // same pattern as the Checklist Templates section.
  const [dueDateWorkflowEnabled, setDueDateWorkflowEnabled] = useState(false);
  const [dueDateWorkflowSteps, setDueDateWorkflowSteps] = useState<{ name: string; dueDate: DueDateSpec }[]>([]);
  const [isSavingDueDateWorkflow, setIsSavingDueDateWorkflow] = useState(false);
  const [dueDateWorkflowMessage, setDueDateWorkflowMessage] = useState('');
  const [paymentPreference, setPaymentPreference] = useState<'stripe' | 'manual' | null>(null);
  // An agent with their own workspace gets paid by their clients, brokerage and coordinator, not by agents.
  const [isAgentAcct, setIsAgentAcct] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setIsAgentAcct(readPersona().workspace === true), 0);
    return () => clearTimeout(t);
  }, []);
  // These blocks are for coordinators who bill agents. A broker, or an agent working under a brokerage, has no use for them.
  const brokerOwner = useBrokerageOwner();
  const teamOwner = useTeamOwner();
  // A brokerage or team owner is paid through Relay (Stripe) only, with no do-it-yourself option.
  const payThroughRelay = brokerOwner === true || teamOwner === true;
  const [inBrokerage, setInBrokerage] = useState(false);
  useEffect(() => {
    if (!isAgentAcct || !isFeatureOnClient('brokerage')) return;
    let live = true;
    authFetch('/api/brokerage')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => live && setInBrokerage(!!j?.current))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [isAgentAcct]);
  const hideFeeBlocks = brokerOwner === true || isAgentAcct || isManagedBrand;
  // RelayManaged: settings are specific to the kind of account. Agents and brokerages only connect a calendar. Coordinators also keep
  // their checklist rules (customizable). No fee defaults, invoicing or "getting paid by agents": a coordinator is paid through RelayManaged.
  const managedAgentish = isManagedBrand && (isAgentAcct || brokerOwner === true);
  const tabs = isManagedBrand ? TAB_INFO.filter((t) => t.id === 'connections' || (t.id === 'workflow' && !managedAgentish)) : TAB_INFO;
  const tab: SettingsTab = tabs.some((t) => t.id === tabRaw) ? tabRaw : tabs[0].id;
  // Automation is a Pro capability (tiers.ts): a Basic agent's server refuses these settings, so do not show them.
  const { level: agentLevel } = useAgentAccess();
  const hideDueWorkflow = brokerOwner === true || (isAgentAcct && inBrokerage) || agentLevel === 'basic';
  const [stripeConnectStatus, setStripeConnectStatus] = useState<{ connected: boolean; status: string | null } | null>(null);
  const [isStartingStripeConnect, setIsStartingStripeConnect] = useState(false);
  const [isSavingPaymentPreference, setIsSavingPaymentPreference] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState('');

  // Checklist templates (Pro/Team only) -- kept separate from the main
  // profile/agent-defaults form above since each template edit is its own
  // save action, not part of the "Save Settings" submit.
  interface TemplateStepDraft {
    name: string;
    dueDate: DueDateSpec;
    required: boolean;
  }
  const EMPTY_STEP_DRAFT: TemplateStepDraft = { name: '', dueDate: { mode: 'none' }, required: false };

  const [templates, setTemplates] = useState<
    {
      id: string;
      name: string;
      steps: { name: string; dueDate?: DueDateSpec | null; required?: boolean }[];
      isBaseline: boolean;
    }[]
  >([]);
  const [canUseCustomTemplates, setCanUseCustomTemplates] = useState(false);
  // Agent Pro (a paid or granted Pro plan, not a brokerage-provided Basic workspace) gets the same automation, integrations and template tools a Pro coordinator has.
  const agentHasPro = isAgentAcct && (canUseCustomTemplates || agentLevel === 'pro');
  const [showBaselineSteps, setShowBaselineSteps] = useState(false);
  const [templateMessage, setTemplateMessage] = useState('');
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null); // 'new' or a template id
  const [templateNameDraft, setTemplateNameDraft] = useState('');
  const [templateStepsDraft, setTemplateStepsDraft] = useState<TemplateStepDraft[]>([EMPTY_STEP_DRAFT]);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [deletingTemplateId, setDeletingTemplateId] = useState<string | null>(null);

  useEffect(() => {
    fetchSettings();
    fetchStripeConnectStatus();
    fetchTemplates();

    // Landing back here from Stripe Connect's hosted onboarding (see
    // /api/stripe/connect/return).
    if (stripeReturnStatus === 'refresh') {
      setPaymentMessage("That link expired before you finished — click Connect Stripe to get a new one.");
    } else if (stripeReturnStatus === 'error') {
      setPaymentMessage('Something went wrong connecting Stripe. Please try again.');
    } else if (stripeReturnStatus === 'connected') {
      setPaymentMessage('Stripe connected.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Arriving via a #checklist-templates link (e.g. from a transaction
  // page) — scroll there once the page has actually rendered. A plain
  // browser anchor-scroll can land in the wrong place because this
  // section's content (and everything above it) only appears after
  // fetchSettings/fetchTemplates resolve.
  useEffect(() => {
    if (loading) return;
    if (typeof window === 'undefined') return;
    const hash = window.location.hash;
    const target = hash.slice(1);
    if (!HASH_TAB[target]) return;
    // Wait a tick so the tab's sections are visible before scrolling.
    setTimeout(() => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }, [loading]);

  // In-page links (#integrations etc.) switch to the tab that holds the section.
  useEffect(() => {
    const onHash = () => {
      const target = window.location.hash.replace('#', '');
      if (!HASH_TAB[target]) return;
      setTab(HASH_TAB[target]);
      setTimeout(() => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const fetchTemplates = async () => {
    try {
      const response = await authFetch('/api/checklist-templates');
      if (!response.ok) return;
      const data = await response.json();
      if (Array.isArray(data.templates)) setTemplates(data.templates);
      setCanUseCustomTemplates(Boolean(data.customChecklists));
    } catch {
      // Non-fatal — the section just shows as unavailable/empty.
    }
  };

  const startNewTemplate = () => {
    setTemplateMessage('');
    setEditingTemplateId('new');
    setTemplateNameDraft('');
    setTemplateStepsDraft([EMPTY_STEP_DRAFT]);
  };

  const startEditTemplate = (template: {
    id: string;
    name: string;
    steps: { name: string; dueDate?: DueDateSpec | null; required?: boolean }[];
  }) => {
    setTemplateMessage('');
    setEditingTemplateId(template.id);
    setTemplateNameDraft(template.name);
    setTemplateStepsDraft(
      template.steps.length > 0
        ? template.steps.map((step) => ({
            name: step.name,
            dueDate: step.dueDate ? normalizeDueDateSpec(step.dueDate) : { mode: 'none' },
            required: step.required === true,
          }))
        : [EMPTY_STEP_DRAFT]
    );
  };

  const cancelEditTemplate = () => {
    setEditingTemplateId(null);
    setTemplateNameDraft('');
    setTemplateStepsDraft([EMPTY_STEP_DRAFT]);
  };

  const updateStepDraft = (index: number, value: string) => {
    setTemplateStepsDraft((prev) => prev.map((s, i) => (i === index ? { ...s, name: value } : s)));
  };

  const updateStepDueDateDraft = (index: number, dueDate: DueDateSpec) => {
    setTemplateStepsDraft((prev) => prev.map((s, i) => (i === index ? { ...s, dueDate } : s)));
  };

  const toggleStepRequiredDraft = (index: number) => {
    setTemplateStepsDraft((prev) => prev.map((s, i) => (i === index ? { ...s, required: !s.required } : s)));
  };

  const addStepDraft = () => {
    setTemplateStepsDraft((prev) => [...prev, EMPTY_STEP_DRAFT]);
  };

  const removeStepDraft = (index: number) => {
    setTemplateStepsDraft((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  const moveStepDraft = (index: number, direction: -1 | 1) => {
    setTemplateStepsDraft((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const saveTemplate = async () => {
    const name = templateNameDraft.trim();
    const steps: { name: string; dueDate?: DueDateSpec; required?: boolean }[] = [];
    for (const s of templateStepsDraft) {
      const trimmedName = s.name.trim();
      if (trimmedName.length === 0) continue;
      const step: { name: string; dueDate?: DueDateSpec; required?: boolean } = { name: trimmedName };
      if (s.dueDate.mode !== 'none') step.dueDate = s.dueDate;
      if (s.required) step.required = true;
      steps.push(step);
    }

    if (!name) {
      setTemplateMessage('Give your template a name.');
      return;
    }
    if (steps.length === 0) {
      setTemplateMessage('Add at least one step.');
      return;
    }

    try {
      setIsSavingTemplate(true);
      setTemplateMessage('');
      const isNew = editingTemplateId === 'new';
      const response = await authFetch(
        isNew ? '/api/checklist-templates' : `/api/checklist-templates/${editingTemplateId}`,
        {
          method: isNew ? 'POST' : 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, steps }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to save template');

      await fetchTemplates();
      setEditingTemplateId(null);
      setTemplateNameDraft('');
      setTemplateStepsDraft([EMPTY_STEP_DRAFT]);
      setTemplateMessage('Template saved.');
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setTemplateMessage(error instanceof Error ? error.message : 'Error saving template');
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const deleteTemplate = async (id: string) => {
    if (!confirm('Delete this checklist template? Deals already using it keep their checklist as-is.')) return;
    try {
      setDeletingTemplateId(id);
      const response = await authFetch(`/api/checklist-templates/${id}`, { method: 'DELETE' });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to delete template');
      }
      await fetchTemplates();
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setTemplateMessage(error instanceof Error ? error.message : 'Error deleting template');
    } finally {
      setDeletingTemplateId(null);
    }
  };

  const fetchStripeConnectStatus = async () => {
    try {
      const response = await authFetch('/api/stripe/connect/account');
      if (!response.ok) return;
      const data = await response.json();
      setStripeConnectStatus({ connected: data.connected, status: data.status });
      setPaymentPreference(data.paymentPreference || null);
    } catch {
      // Non-fatal — section just shows as "not connected".
    }
  };

  const handleConnectStripe = async () => {
    setIsStartingStripeConnect(true);
    setPaymentMessage('');
    try {
      const response = await authFetch('/api/stripe/connect/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: 'settings' }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to start Stripe Connect');
      // Opens in a new tab -- this is a one-time, single-use link, so
      // reusing this tab for it would strand the settings page the TC was
      // already on. Unlike a same-tab redirect, this page stays mounted,
      // so the button needs to reset itself rather than relying on
      // navigation to unmount it.
      window.open(data.url, '_blank', 'noopener,noreferrer');
      setIsStartingStripeConnect(false);
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setPaymentMessage(error instanceof Error ? error.message : 'Error connecting to Stripe');
      setIsStartingStripeConnect(false);
    }
  };

  const handleSetPaymentPreference = async (pref: 'stripe' | 'manual') => {
    setIsSavingPaymentPreference(true);
    setPaymentMessage('');
    try {
      const response = await authFetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentPreference: pref }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to save payment preference');
      setPaymentPreference(pref);
      setPaymentMessage('Saved.');
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setPaymentMessage(error instanceof Error ? error.message : 'Error saving payment preference');
    } finally {
      setIsSavingPaymentPreference(false);
    }
  };

  const fetchSettings = async () => {
    try {
      const response = await authFetch('/api/auth/me');
      if (!response.ok) throw new Error('Failed to load settings');
      const data = await response.json();
      setFullName(data.fullName ?? '');
      setDefaultFlatFee(String(data.defaultFlatFee ?? 400));
      setDefaultListingFee(typeof data.defaultListingFee === 'number' ? String(data.defaultListingFee) : '');
      setInvoiceDueDays(String(data.invoiceDueDays ?? 30));
      setDueDateWorkflowEnabled(data.dueDateWorkflowEnabled === true);
      if (Array.isArray(data.dueDateWorkflowSteps)) {
        setDueDateWorkflowSteps(
          data.dueDateWorkflowSteps.map((s: { name: string; dueDate?: unknown }) => ({
            name: s.name,
            dueDate: normalizeDueDateSpec(s.dueDate),
          }))
        );
      }
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      console.error('Error fetching settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateDueDateWorkflowStep = (index: number, dueDate: DueDateSpec) => {
    setDueDateWorkflowSteps((prev) => prev.map((s, i) => (i === index ? { ...s, dueDate } : s)));
  };

  const saveDueDateWorkflow = async () => {
    setIsSavingDueDateWorkflow(true);
    setDueDateWorkflowMessage('');
    try {
      const response = await authFetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dueDateWorkflowEnabled, dueDateWorkflowSteps }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to save');

      setDueDateWorkflowEnabled(data.dueDateWorkflowEnabled === true);
      if (Array.isArray(data.dueDateWorkflowSteps)) {
        setDueDateWorkflowSteps(
          data.dueDateWorkflowSteps.map((s: { name: string; dueDate?: unknown }) => ({
            name: s.name,
            dueDate: normalizeDueDateSpec(s.dueDate),
          }))
        );
      }
      setDueDateWorkflowMessage('Saved.');
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setDueDateWorkflowMessage(error instanceof Error ? error.message : 'Error saving');
    } finally {
      setIsSavingDueDateWorkflow(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setMessage('');

    try {
      const response = await authFetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          defaultFlatFee: parseFloat(defaultFlatFee) || 0,
          defaultListingFee: defaultListingFee.trim() === '' ? null : parseFloat(defaultListingFee) || 0,
          defaultPercentFee: 0,
          invoiceDueDays: parseInt(invoiceDueDays, 10) || 30,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to save settings');

      setFullName(data.fullName ?? '');
      setDefaultFlatFee(String(data.defaultFlatFee));
      setDefaultListingFee(typeof data.defaultListingFee === 'number' ? String(data.defaultListingFee) : '');
      setInvoiceDueDays(String(data.invoiceDueDays));
      setMessage('Settings saved.');
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        router.push('/auth');
        return;
      }
      setMessage(error instanceof Error ? error.message : 'Error saving settings');
    } finally {
      setIsSaving(false);
    }
  };

  // Controlled number inputs: keep the raw string in state so backspacing
  // to empty doesn't get immediately coerced back to "0", and don't let
  // mouse-wheel scrolling over a focused field change its value.
  const handleNumberChange =
    (setter: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
      setter(e.target.value);
    };
  const blurOnWheel = (e: React.WheelEvent<HTMLInputElement>) => e.currentTarget.blur();

  if (loading) {
    return (
      <div className="p-4 md:p-8">
        <div className="flex items-center justify-center py-24">
          <div className="text-center">
            <div className="w-12 h-12 rounded-full border-4 border-slate-600 border-t-blue-400 animate-spin mx-auto mb-4" />
            <p className="text-slate-400">Loading settings...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-5xl">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-display font-semibold text-slate-100 mb-1">Settings</h1>
        <p className="text-slate-400">Preferences used across your account</p>
      </div>

      <div className="md:flex md:gap-8 md:items-start">
      <nav
        aria-label="Settings sections"
        className="mb-6 flex gap-2 overflow-x-auto md:mb-0 md:w-60 md:shrink-0 md:flex-col md:overflow-visible md:sticky md:top-6"
      >
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                if (typeof window !== 'undefined') window.history.replaceState(null, '', `?tab=${t.id}`);
              }}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center gap-3 shrink-0 rounded-xl border px-4 py-3 text-left transition ${
                active
                  ? 'bg-blue-600 border-blue-400 text-white'
                  : 'bg-slate-900 border-white/10 text-slate-300 hover:bg-slate-800 hover:text-slate-100'
              }`}
            >
              <svg className="w-5 h-5 shrink-0" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                <path d={t.icon} />
              </svg>
              <span>
                <span className="block text-sm font-semibold">{t.label}</span>
                <span className="hidden md:block text-xs text-slate-500">{t.hint}</span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="min-w-0 flex-1 max-w-2xl">

      {message && (
        <div
          className={`mb-6 p-4 border rounded-lg ${
            message.includes('Error') || message.includes('Add the')
              ? 'bg-red-900/30 border-red-700 text-red-200'
              : 'bg-green-900/20 border-green-700/50 text-green-300'
          }`}
        >
          {message}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        <div className={tab === 'profile' ? 'space-y-6' : 'hidden'}>
        <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-6">
          <h2 className="text-lg font-bold text-slate-100 mb-1">Your Profile</h2>
          <p className="text-sm text-slate-400 mb-6">
            Shown to teammates on your Collaborate roster instead of your bare email address.
          </p>
          <div>
            <label className="text-sm text-slate-400 block mb-2">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Jane Smith"
              className="w-full bg-slate-800/70 border border-white/10 rounded-xl px-4 py-2 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <LogoSettingsCard />
        <AppInstallCard />
        </div>

        <div className={tab === 'payments' ? 'space-y-6' : 'hidden'}>
        {!hideFeeBlocks && (
          <>
        <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-6">
          <h2 className="text-lg font-bold text-slate-100 mb-1">Agent Defaults</h2>
          <p className="text-sm text-slate-400 mb-6">
            Pre-fills the fee fields whenever you add a new agent. You can still change these per agent.
          </p>

          <div className="grid gap-6">
            <div>
              <label className="text-sm text-slate-400 block mb-2">Default transaction coordination fee</label>
              <MoneyInput
                value={defaultFlatFee}
                onValueChange={setDefaultFlatFee}
                placeholder="400"
                aria-label="Default flat fee per deal"
                className="w-full bg-slate-800/70 border border-white/10 rounded-xl px-4 py-2 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-sm text-slate-400 block mb-2">Default listing fee (optional)</label>
              <MoneyInput
                value={defaultListingFee}
                onValueChange={setDefaultListingFee}
                placeholder="250"
                aria-label="Default listing fee"
                className="w-full bg-slate-800/70 border border-white/10 rounded-xl px-4 py-2 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

          </div>
        </div>

        <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-6">
          <h2 className="text-lg font-bold text-slate-100 mb-1">Invoicing</h2>
          <p className="text-sm text-slate-400 mb-6">
            How many days an agent has to pay after an invoice is generated. You can still change the due date on
            any individual invoice afterward.
          </p>
          <div className="max-w-xs">
            <label className="text-sm text-slate-400 block mb-2">Due in (days)</label>
            <input
              type="number"
              value={invoiceDueDays}
              onChange={handleNumberChange(setInvoiceDueDays)}
              onWheel={blurOnWheel}
              placeholder="30"
              step="1"
              min="1"
              max="365"
              className="w-full bg-slate-800/70 border border-white/10 rounded-xl px-4 py-2 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>
          </>
        )}
        </div>

        <div className={tab === 'workflow' ? 'space-y-6' : 'hidden'}>
        {!hideDueWorkflow && (
        <div id="due-date-workflow" className="bg-slate-900/60 border border-white/10 rounded-2xl p-6 scroll-mt-6">
          <h2 className="text-lg font-bold text-slate-100 mb-1">Due-Date Workflow</h2>
          <p className="text-sm text-slate-400 mb-6">
            Off by default -- no checklist step gets a due date unless you turn this on. Once on, set your own
            rule for each Baseline step below (or leave a step on &quot;No due date&quot;). You can always fine-tune
            any individual step&apos;s date later from that transaction&apos;s own page.
          </p>

          {dueDateWorkflowMessage && (
            <div className="mb-4 text-sm text-slate-300">{dueDateWorkflowMessage}</div>
          )}

          <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer mb-4">
            <input
              type="checkbox"
              checked={dueDateWorkflowEnabled}
              onChange={(e) => setDueDateWorkflowEnabled(e.target.checked)}
              className="w-4 h-4 rounded border-slate-500 bg-slate-700 text-blue-500 focus:ring-0 focus:ring-offset-0 cursor-pointer"
            />
            Automatically calculate due dates
          </label>

          {dueDateWorkflowEnabled && (
            <div className="space-y-2 mb-6">
              {dueDateWorkflowSteps.map((step, index) => (
                <div
                  key={step.name}
                  className="flex flex-wrap items-center justify-between gap-2 bg-slate-800/50 border border-slate-600 rounded-lg px-4 py-3"
                >
                  <span className="text-slate-200 text-sm">{step.name}</span>
                  <DueDateControl value={step.dueDate} onChange={(next) => updateDueDateWorkflowStep(index, next)} />
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={saveDueDateWorkflow}
            disabled={isSavingDueDateWorkflow}
            className="px-5 py-2 bg-blue-500 hover:bg-blue-400 text-white font-semibold rounded-lg transition disabled:opacity-50 text-sm"
          >
            {isSavingDueDateWorkflow ? 'Saving...' : 'Save'}
          </button>
        </div>
        )}

        </div>
        <div className={tab === 'connections' ? 'space-y-6' : 'hidden'}>
          <ConnectedAccountsCard />
          {(!isAgentAcct || agentHasPro) && <IntegrationsCard />}
        </div>
        <div className={tab === 'workflow' ? 'space-y-6' : 'hidden'}>
          {(!isAgentAcct || agentHasPro) && <DealWorkflowCard />}
          {(!isAgentAcct || agentHasPro) && <AutomationSettingsCard />}
        </div>

        <div className={tab === 'workflow' ? 'space-y-6' : 'hidden'}>
        <div id="checklist-templates" className="bg-slate-900/60 border border-white/10 rounded-2xl p-6 scroll-mt-6">
          <div className="flex items-start justify-between gap-4 mb-1">
            <h2 className="text-lg font-bold text-slate-100">Checklist Templates</h2>
            {canUseCustomTemplates && (
              <span className="inline-block px-2.5 py-1 bg-blue-500/20 border border-blue-500/50 text-blue-300 text-xs font-semibold rounded-full shrink-0">
                Pro / Team
              </span>
            )}
          </div>
          <p className="text-sm text-slate-400 mb-6">
            Every deal starts from the Baseline checklist below for free. On Pro and Team, build your own
            checklist templates &mdash; add, remove, and reorder steps like widgets, and optionally give any step
            its own due date rule &mdash; and pick one per deal when you create it. Editing or deleting a template
            never changes the checklist on deals that already used it.
          </p>

          {templateMessage && (
            <div className="mb-4 text-sm text-slate-300">{templateMessage}</div>
          )}

          <div className="space-y-3 mb-6">
            <div className="bg-slate-800/50 border border-slate-600 rounded-lg px-4 py-3">
              <p className="text-slate-100 font-medium text-sm">Baseline (default)</p>
              <p className="text-slate-500 text-xs">
                <button
                  type="button"
                  onClick={() => setShowBaselineSteps((prev) => !prev)}
                  className="text-blue-400 hover:text-blue-300 underline underline-offset-2"
                >
                  6 steps
                </button>
                {' '}&middot; always available
              </p>
              {showBaselineSteps && (
                <ol className="mt-3 pt-3 border-t border-slate-700 text-sm text-slate-300 space-y-1 list-decimal list-inside">
                  {TASK_TEMPLATE.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ol>
              )}
            </div>

            {templates
              .filter((t) => !t.isBaseline)
              .map((template) => (
                <div
                  key={template.id}
                  className="flex items-center justify-between gap-4 bg-slate-800/50 border border-slate-600 rounded-lg px-4 py-3"
                >
                  <div>
                    <p className="text-slate-100 font-medium text-sm">{template.name}</p>
                    <p className="text-slate-500 text-xs">
                      {template.steps.length} steps
                      {template.steps.some((s) => s.required) &&
                        ` · ${template.steps.filter((s) => s.required).length} required`}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditTemplate(template)}
                      className="text-blue-400 hover:text-blue-300 text-sm font-medium transition"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTemplate(template.id)}
                      disabled={deletingTemplateId === template.id}
                      className="text-slate-500 hover:text-red-400 text-sm font-medium transition disabled:opacity-50"
                    >
                      {deletingTemplateId === template.id ? 'Deleting...' : 'Delete'}
                    </button>
                  </div>
                </div>
              ))}
          </div>

          {!canUseCustomTemplates ? (
            <div className="bg-blue-900/10 border border-blue-800/40 rounded-lg p-4 text-sm text-blue-200/90">
              Building your own checklist templates is available on the Pro and Team plans.{' '}
              <Link href="/dashboard/account" className="text-blue-400 hover:text-blue-300 font-medium transition">
                Upgrade
              </Link>{' '}
              to create one.
            </div>
          ) : editingTemplateId ? (
            <div className="bg-slate-800/50 border border-slate-600 rounded-lg p-6">
              <div className="mb-4">
                <label className="text-sm text-slate-400 block mb-2">Template Name</label>
                <input
                  type="text"
                  value={templateNameDraft}
                  onChange={(e) => setTemplateNameDraft(e.target.value)}
                  placeholder="e.g., Cash Deals"
                  className="w-full bg-slate-800/70 border border-white/10 rounded-xl px-4 py-2 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between mb-2">
                <label className="text-sm text-slate-400">Steps</label>
                <span className="text-xs text-slate-500">Due date is optional -- pick when each step should come due</span>
              </div>
              <div className="space-y-2 mb-4">
                {templateStepsDraft.map((step, index) => (
                  <div key={index} className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-500 text-xs w-5 text-right shrink-0">{index + 1}.</span>
                    <input
                      type="text"
                      value={step.name}
                      onChange={(e) => updateStepDraft(index, e.target.value)}
                      placeholder={`Step ${index + 1}`}
                      className="flex-1 min-w-[10rem] bg-slate-800/70 border border-white/10 rounded-xl px-3 py-2 text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none text-sm"
                    />
                    <DueDateControl value={step.dueDate} onChange={(next) => updateStepDueDateDraft(index, next)} />
                    <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer shrink-0" title="Flag this step as required -- shown wherever this template is shown, not enforced on the deal itself">
                      <input
                        type="checkbox"
                        checked={step.required}
                        onChange={() => toggleStepRequiredDraft(index)}
                        className="w-3.5 h-3.5 rounded border-slate-500 bg-slate-600 text-amber-500 focus:ring-amber-500/40"
                      />
                      Required
                    </label>
                    <button
                      type="button"
                      onClick={() => moveStepDraft(index, -1)}
                      disabled={index === 0}
                      className="text-slate-400 hover:text-slate-200 disabled:opacity-30 disabled:hover:text-slate-400 transition p-1"
                      title="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => moveStepDraft(index, 1)}
                      disabled={index === templateStepsDraft.length - 1}
                      className="text-slate-400 hover:text-slate-200 disabled:opacity-30 disabled:hover:text-slate-400 transition p-1"
                      title="Move down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => removeStepDraft(index)}
                      disabled={templateStepsDraft.length <= 1}
                      className="text-slate-500 hover:text-red-400 disabled:opacity-30 disabled:hover:text-slate-500 transition p-1"
                      title="Remove step"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={addStepDraft}
                className="text-blue-400 hover:text-blue-300 text-sm font-medium transition mb-6"
              >
                + Add Step
              </button>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={saveTemplate}
                  disabled={isSavingTemplate}
                  className="px-5 py-2 bg-blue-500 hover:bg-blue-400 text-white font-semibold rounded-lg transition disabled:opacity-50 text-sm"
                >
                  {isSavingTemplate ? 'Saving...' : 'Save Template'}
                </button>
                <button
                  type="button"
                  onClick={cancelEditTemplate}
                  disabled={isSavingTemplate}
                  className="px-5 py-2 border border-slate-600 hover:border-slate-500 text-slate-300 hover:text-slate-100 rounded-lg transition disabled:opacity-50 text-sm"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={startNewTemplate}
              className="px-5 py-2.5 bg-slate-600 hover:bg-slate-600 border border-slate-600 text-slate-100 font-semibold rounded-lg transition text-sm"
            >
              + New Template
            </button>
          )}
        </div>
        </div>

        <div className={tab === 'payments' ? 'space-y-6' : 'hidden'}>
        <div id="getting-paid" className="bg-slate-900/60 border border-white/10 rounded-2xl p-6 scroll-mt-6">
          <h2 className="text-lg font-bold text-slate-100 mb-1">{isAgentAcct || payThroughRelay ? 'Get paid through Relay' : 'Getting Paid by Agents'}</h2>
          <p className="text-sm text-slate-400 mb-6">
            {payThroughRelay ? (
              <>
                Connect Stripe and Relay handles your payments. Every invoice gets a &quot;Pay Online&quot; link, agents pay by card or bank
                transfer without creating an account, and the money lands directly in your own Stripe account (Relay never touches the funds).
                {brokerOwner === true && ' You can also pay your agents their commissions through Relay.'}
                {paymentPreference === 'manual' && ' You are currently collecting payment yourself; connect Stripe to switch.'}
              </>
            ) : isAgentAcct ? (
              <>
                Connect Stripe so the money you are owed, such as your commission from your brokerage and invoices you send, can be paid to you
                online. It lands directly in your own Stripe account (Relay never touches the funds). Until payments through Relay are switched
                on, your brokerage pays you the usual way and records it in Relay, so connecting now just gets you ready.
              </>
            ) : (
              <>
                Choose how agents pay your transaction coordination invoices. Connect Stripe for a real
                &quot;Pay Online&quot; link &mdash; agents pay by card or bank transfer without creating an account, and
                the money lands directly in your own Stripe account (Relay never touches the funds). Or handle it
                yourself outside the platform (Zelle, PayPal, a check, etc.) and mark invoices paid yourself as the
                money comes in.
              </>
            )}
          </p>

          {paymentMessage && (
            <div className="mb-4 text-sm text-slate-300">{paymentMessage}</div>
          )}

          <div className={`grid gap-4 ${payThroughRelay ? 'max-w-xl' : 'md:grid-cols-2'}`}>
            <div
              className={`rounded-lg border p-5 ${
                paymentPreference === 'stripe' ? 'border-blue-500 bg-slate-800/50' : 'border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="font-semibold text-slate-100 text-sm">Stripe</h3>
                {stripeConnectStatus?.status === 'approved' ? (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-900/30 text-green-300 border border-green-700/50">
                    Connected
                  </span>
                ) : stripeConnectStatus?.connected ? (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-900/30 text-blue-300 border border-blue-700/50">
                    Incomplete
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-slate-500 mb-4">
                Real online payments &mdash; card or bank transfer, straight to your Stripe account.
              </p>
              {stripeConnectStatus?.status === 'approved' ? (
                paymentPreference === 'stripe' ? (
                  <p className="text-xs text-slate-500">This is how you currently get paid.</p>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSetPaymentPreference('stripe')}
                    disabled={isSavingPaymentPreference}
                    className="text-sm px-4 py-2 bg-slate-600 hover:bg-slate-600 border border-slate-600 text-slate-100 font-semibold rounded-lg transition disabled:opacity-50"
                  >
                    Use Stripe
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={handleConnectStripe}
                  disabled={isStartingStripeConnect}
                  className="text-sm px-4 py-2 bg-slate-600 hover:bg-slate-600 border border-slate-600 text-slate-100 font-semibold rounded-lg transition disabled:opacity-50"
                >
                  {isStartingStripeConnect
                    ? 'Opening...'
                    : stripeConnectStatus?.connected
                    ? 'Finish connecting Stripe'
                    : 'Connect Stripe'}
                </button>
              )}
            </div>

            {!payThroughRelay && <div
              className={`rounded-lg border p-5 ${
                paymentPreference === 'manual' ? 'border-blue-500 bg-slate-800/50' : 'border-slate-600'
              }`}
            >
              <h3 className="font-semibold text-slate-100 text-sm mb-3">Handle it yourself</h3>
              <p className="text-xs text-slate-500 mb-4">
                {isAgentAcct ? 'You are paid directly (Zelle, Venmo, PayPal, a check, etc.).' : 'Agents pay you directly (Zelle, Venmo, PayPal, a check, etc.).'} Mark invoices paid yourself once
                you&apos;ve received the money.
              </p>
              {paymentPreference === 'manual' ? (
                <p className="text-xs text-slate-500">This is how you currently get paid.</p>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSetPaymentPreference('manual')}
                  disabled={isSavingPaymentPreference}
                  className="text-sm px-4 py-2 bg-slate-600 hover:bg-slate-600 border border-slate-600 text-slate-100 font-semibold rounded-lg transition disabled:opacity-50"
                >
                  Use manual payments
                </button>
              )}
            </div>}
          </div>
        </div>
        </div>


        <div className={tab === 'connections' ? 'space-y-6' : 'hidden'}>
        <QuickBooksConnectCard audience={brokerOwner === true ? 'brokerage' : 'tc'} />

        <CalendarConnectCard audience="tc" />
        </div>


        <div className={`flex gap-3 py-2 ${tab === 'profile' || tab === 'payments' ? '' : 'hidden'}`}>
          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-3 bg-blue-500 hover:bg-blue-400 text-white font-semibold rounded-lg transition disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
      </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <SettingsContent />
    </Suspense>
  );
}
