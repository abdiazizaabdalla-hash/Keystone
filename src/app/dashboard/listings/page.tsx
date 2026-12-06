'use client';

import AiReadTips from '@/components/AiReadTips';
import { useAgentHasPortalAccess } from '@/lib/useAgentPortalAccess';
import MoneyInput from '@/components/MoneyInput';
import PhoneInput from '@/components/PhoneInput';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authFetch, AuthRequiredError } from '@/lib/authClient';
import { useManagedScope } from '@/lib/useManagedScope';
import ScopeToggle from '@/components/managed/ScopeToggle';
import { uploadIncoming, type UploadedFile } from '@/lib/incomingUploadClient';
import { formatDisplayDate } from '@/lib/dueDates';
import { LISTING_STATUS_LABEL, daysOnMarket, type ListingStatus } from '@/lib/listingsShared';
import { useListingsImport } from '@/components/useListingsImport';
import { useBrokerageOwner } from '@/lib/useBrokerageOwner';
import { useAgentAccess } from '@/lib/useAgentAccess';
import { readPersona } from '@/lib/persona';
import InvitePersonModal, { type PickedPerson } from '@/components/InvitePersonModal';
import { isManagedBrand } from '@/lib/brand';
import { AutoSendBox, useAutoSend, runAutoSend } from '@/components/managed/AutoSend';
import { ManagedStartBanner, ManagedApproveBox, useManagedStart, linkManagedFile } from '@/components/managed/StartFile';
import AgentListingsList from '@/components/AgentListingsList';
import ApplyAutomations, { applyAutomations } from '@/components/ApplyAutomations';

interface ListingRow {
  id: string;
  property_address: string;
  seller_name: string | null;
  list_price: number | null;
  planned_list_date: string | null;
  status: ListingStatus;
  archived_at?: string | null;
  archive_reason?: string | null;
  agent_name: string | null;
  /** Added by the agent's coordinator and shared with them. */
  shared?: boolean;
  /** An agent invited this coordinator onto their listing. */
  coordinated?: boolean;
  tasks_total: number;
  tasks_done: number;
  overdue_count: number;
  next_due_date: string | null;
  open_offers: number;
  listed_on?: string | null;
}
interface AgentOption {
  id: string;
  name: string;
  email?: string | null;
}
interface FoundPerson {
  role: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  include: boolean;
}

const SELLER_ROLE = /seller|owner|trustee|executor|principal/i;
const normName = (v: string) => v.toLowerCase().replace(/[^a-z]/g, '');

const inputCls =
  'w-full bg-slate-800/70 border border-white/10 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none';

const STATUS_STYLE: Record<ListingStatus, string> = {
  preparing: 'bg-amber-900/30 text-amber-300 border-amber-700/50',
  active: 'bg-green-900/30 text-green-300 border-green-700/50',
  under_offer: 'bg-blue-900/30 text-blue-300 border-blue-700/50',
  converted: 'bg-slate-700 text-slate-300 border-slate-600',
  expired: 'bg-red-900/30 text-red-300 border-red-700/50',
  withdrawn: 'bg-slate-700 text-slate-400 border-slate-600',
};

const money = (n: number | null) => (n ? `$${Number(n).toLocaleString('en-US')}` : '—');

function OwnListings({ hideTitle = false }: { hideTitle?: boolean }) {
  const { readOnly } = useAgentAccess();
  const router = useRouter();
  const [allListings, setListings] = useState<ListingRow[]>([]);
  const scope = useManagedScope();
  const listings = useMemo(() => scope.onlyLs(allListings), [scope, allListings]);
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [pickingAgent, setPickingAgent] = useState(false);
  // An agent listing their own property is the listing agent: nothing to choose.
  const [isAgentAcct, setIsAgentAcct] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setIsAgentAcct(readPersona().workspace === true), 0);
    return () => clearTimeout(t);
  }, []);
  const soloAgentId = isAgentAcct && agents.length > 0 ? agents[0].id : null;
  // Whether the listing agent is emailed a portal invite on create (turn off to invite them yourself later).
  const [inviteAgent, setInviteAgent] = useState(false);
  const [skipPortal, setSkipPortal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'open' | 'all' | 'archived'>('open');
  const [showNew, setShowNew] = useState(() => { try { return new URLSearchParams(window.location.search).get('new') === '1'; } catch { return false; } });
  const managed = useManagedStart();
  const auto = useAutoSend();
  const [read, setRead] = useState({ city: '', state: '', dealCategory: '' });
  const [managedOk, setManagedOk] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  // Arriving from RelayManaged (?managed=...): open the same new-listing form straight away.
  useEffect(() => { if (managed.ready) { const t = setTimeout(() => setShowNew(true), 0); return () => clearTimeout(t); } }, [managed.ready]);
  const [saving, setSaving] = useState(false);
  const [automationIds, setAutomationIds] = useState<string[]>([]);
  const [formError, setFormError] = useState('');
  // The same property is already being listed: offer to open it, or add this one anyway.
  const [dupListing, setDupListing] = useState<{ id: string; message: string } | null>(null);
  const [form, setForm] = useState({
    propertyAddress: '',
    agentId: '',
    sellerName: '',
    sellerEmail: '',
    sellerPhone: '',
    listPrice: '',
    plannedListDate: '',
    notes: '',
    templateName: 'Standard',
  });
  const [templateNames, setTemplateNames] = useState<string[]>(['Standard']);
  const agentHasPortal = useAgentHasPortalAccess(form.agentId || null);
  const giveAccess = agentHasPortal ? !skipPortal : inviteAgent;
  // Starting from an uploaded listing agreement
  const [aiAvailable, setAiAvailable] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const agreementUpload = useRef<UploadedFile | null>(null);
  const [reading, setReading] = useState(false);
  const [readMsg, setReadMsg] = useState('');
  const [found, setFound] = useState<FoundPerson[]>([]);

  const handleAuth = useCallback(
    (err: unknown) => {
      if (err instanceof AuthRequiredError) {
        router.push('/auth');
        return true;
      }
      return false;
    },
    [router]
  );

  const addPickedAgent = async (p: PickedPerson) => {
    let id = p.agentId;
    if (!id) {
      const res = await authFetch('/api/agents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: p.name || p.email, email: p.email }) });
      const made = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(made.error || 'Could not add the agent');
      id = made.id as string;
      setAgents((prev) => [...prev, { id: id as string, name: p.name || p.email, email: p.email }]);
    }
    setForm((prev) => ({ ...prev, agentId: id as string }));
  };
  const load = useCallback(async () => {
    try {
      const [lRes, aRes, xRes, tRes] = await Promise.all([
        authFetch('/api/listings'),
        authFetch('/api/agents'),
        authFetch('/api/listings/extract-agreement').catch(() => null),
        authFetch('/api/listing-template').catch(() => null),
      ]);
      if (tRes && tRes.ok) {
        const t = await tRes.json().catch(() => ({}));
        if (Array.isArray(t.names) && t.names.length) setTemplateNames(t.names);
      }
      const l = await lRes.json();
      const a = await aRes.json();
      if (xRes && xRes.ok) setAiAvailable(Boolean((await xRes.json()).available));
      if (!lRes.ok) throw new Error(l.error || 'Failed to load listings');
      setListings(l);
      if (Array.isArray(a)) setAgents(a.map((x: AgentOption) => ({ id: x.id, name: x.name, email: x.email ?? null })));
      setError('');
    } catch (err) {
      if (handleAuth(err)) return;
      setError(err instanceof Error ? err.message : 'Failed to load listings');
    } finally {
      setLoading(false);
    }
  }, [handleAuth]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const importer = useListingsImport(load);

  const visible = useMemo(
    () => (filter === 'all' ? listings : filter === 'archived' ? listings.filter((l) => l.archived_at) : listings.filter((l) => !l.archived_at && (l.status === 'preparing' || l.status === 'active' || l.status === 'under_offer'))),
    [listings, filter]
  );

  const resetNew = () => {
    setForm({ propertyAddress: '', agentId: '', sellerName: '', sellerEmail: '', sellerPhone: '', listPrice: '', plannedListDate: '', notes: '', templateName: 'Standard' });
    setPdfFile(null);
    agreementUpload.current = null;
    setFound([]);
    setReadMsg('');
    setFormError('');
    setAutomationIds([]);
  };

  const readAgreement = async (file: File) => {
    setPdfFile(file);
    setReading(true);
    setReadMsg('');
    setFormError('');
    try {
      // Straight to private storage first (large agreements are fine), then Relay reads it from there.
      const [uploaded] = await uploadIncoming([file]);
      agreementUpload.current = uploaded;
      const res = await authFetch('/api/listings/extract-agreement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uploads: [uploaded] }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReadMsg(data.error || 'Could not read the agreement.');
        return;
      }
      const f = data.fields || {};
      const people: FoundPerson[] = (Array.isArray(f.people) ? f.people : [])
        .map((p: Record<string, unknown>) => ({
          role: String(p.role || '').trim(),
          name: String(p.name || '').trim(),
          email: String(p.email || '').trim(),
          phone: String(p.phone || '').trim(),
          company: String(p.company || '').trim(),
          include: true,
        }))
        .filter((p: FoundPerson) => p.name || p.email);
      setRead({ city: String(f.propertyCity || ''), state: String(f.propertyState || ''), dealCategory: String(f.dealCategory || '') });
      const firstSeller = people.find((p) => SELLER_ROLE.test(p.role));
      // Match the listing agent against the agents already set up
      const agentPerson = people.find((p) => /listing agent|agent|realtor|salesperson/i.test(p.role) && !/broker(age)?$/i.test(p.role));
      const matchedAgent = agentPerson ? agents.find((a) => normName(a.name) === normName(agentPerson.name)) : undefined;
      const noteParts = [
        f.listingType ? `Listing type: ${f.listingType}` : '',
        f.mlsNumber ? `MLS #: ${f.mlsNumber}` : '',
        f.expirationDate ? `Listing expires: ${f.expirationDate}` : '',
        f.commissionSummary ? `Fees: ${f.commissionSummary}` : '',
        f.notes ? `Double-check: ${f.notes}` : '',
      ].filter(Boolean);
      setForm((prev) => ({
        ...prev,
        propertyAddress: prev.propertyAddress || String(f.propertyAddress || ''),
        listPrice: prev.listPrice || (Number(f.listPrice) > 0 ? String(Math.round(Number(f.listPrice))) : ''),
        plannedListDate: prev.plannedListDate || String(f.agreementStartDate || ''),
        sellerName: prev.sellerName || firstSeller?.name || '',
        sellerEmail: prev.sellerEmail || firstSeller?.email || '',
        sellerPhone: prev.sellerPhone || firstSeller?.phone || '',
        agentId: prev.agentId || matchedAgent?.id || '',
        notes: prev.notes || noteParts.join('\n'),
      }));
      // The seller is already in the form fields, so only list everyone else for review
      setFound(people.filter((p) => p !== firstSeller));
      setReadMsg(
        `Read the agreement. Check everything below before creating — ${people.length} ${people.length === 1 ? 'person' : 'people'} found.` +
          (agentPerson && !matchedAgent && !soloAgentId ? ` The listing agent (${agentPerson.name}) isn't set up in Relay yet, so pick one below.` : '')
      );
    } catch (err) {
      if (handleAuth(err)) return;
      setReadMsg('Could not read the agreement. You can enter the details yourself.');
    } finally {
      setReading(false);
    }
  };

  const create = async (e: React.FormEvent | null, allowDuplicate = false) => {
    e?.preventDefault();
    setFormError('');
    setDupListing(null);
    setSaving(true);
    try {
      if (managed.id && createdId) { await linkManagedFile(managed.id, createdId, managedOk); router.push(`/dashboard/listings/${createdId}`); return; }
      if (managed.id && !managedOk) throw new Error('Check the box to confirm everything looks right.');
      const res = await authFetch('/api/listings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          allowDuplicate,
          inviteAgent: soloAgentId ? false : giveAccess,
          agentId: soloAgentId ?? (form.agentId || null),
          contacts: found.filter((p) => p.include).map((p) => ({ role: p.role, name: p.name, email: p.email, phone: p.phone })),
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.code === 'duplicate_listing') {
        setDupListing({ id: data.existing?.id, message: data.error });
        setSaving(false);
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Failed to create listing');
      // Keep the agreement itself on the listing (best effort — the listing already exists)
      if (pdfFile) {
        try {
          const uploaded = agreementUpload.current ?? (await uploadIncoming([pdfFile]))[0];
          await authFetch(`/api/listings/${data.id}/documents`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uploads: [uploaded], documentType: 'Listing Agreement' }),
          });
        } catch {
          /* the listing page lets them upload it again */
        }
      }
      if (automationIds.length) {
        const problem = await applyAutomations({ listingId: data.id }, automationIds);
        if (problem) {
          try { sessionStorage.setItem('relay-automation-apply-error', problem); } catch { /* the listing page still shows what is applied */ }
        }
      }
      if (!managed.id && isAgentAcct) {
        const out = await runAutoSend(auto, { address: form.propertyAddress, city: read.city, state: read.state, dealCategory: read.dealCategory, side: 'Seller', keyDate: form.plannedListDate }, 'listing', data.id);
        if (out.note) { try { sessionStorage.setItem('rm-send-note', out.note); } catch { /* optional */ } }
      }
      if (managed.id) { setCreatedId(data.id); await linkManagedFile(managed.id, data.id, managedOk); }
      router.push(`/dashboard/listings/${data.id}`);
    } catch (err) {
      if (handleAuth(err)) return;
      setFormError(err instanceof Error ? err.message : 'Failed to create listing');
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-4 md:p-8">
        <p className="text-slate-400">Loading listings…</p>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        {hideTitle ? <div /> : (
          <div>
            <h1 className="text-2xl md:text-3xl font-display font-semibold text-slate-100 mb-1">Listings</h1>
            <p className="text-slate-400">Everything before the contract: prep, go-live, showings and offers. An accepted offer becomes a deal.</p>
            {scope.show && <div className="mt-3"><ScopeToggle mode={scope.mode} onChange={scope.setMode} /></div>}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/dashboard/listings/template" className="text-sm text-slate-400 hover:text-slate-200">
            Edit default checklist
          </Link>
          {!readOnly && scope.canCreate && (
          <button
            type="button"
            onClick={importer.openPicker}
            disabled={importer.working}
            className="px-4 py-2.5 border border-white/15 text-slate-200 hover:bg-white/10 text-sm font-semibold rounded-lg transition disabled:opacity-50"
          >
            {importer.working ? 'Importing…' : 'Import CSV'}
          </button>
          )}
          {isManagedBrand && !scope.canCreate && scope.show && <Link href="/dashboard/managed/relay" className="text-sm font-semibold text-[#2563eb]">Run your own listings on relaytc.com →</Link>}
          {!readOnly && scope.canCreate && (
          <button
            type="button"
            data-tour="new-listing-btn"
            onClick={() => {
              setFormError('');
              setShowNew(true);
            }}
            className="px-4 py-2.5 bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold rounded-lg transition"
          >
            + New listing
          </button>
          )}
        </div>
      </div>

      {importer.input}
      {importer.banner && <div className="mb-4">{importer.banner}</div>}
      {error && <p className="mb-4 text-sm text-red-400">{error}</p>}

      <div className="mb-4 flex items-center gap-2 text-sm">
        {(['open', 'all', ...(listings.some((l) => l.archived_at) ? ['archived' as const] : [])] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-full border ${filter === f ? 'border-blue-500 text-blue-300 bg-blue-900/20' : 'border-slate-600 text-slate-400 hover:text-slate-200'}`}
          >
            {f === 'open' ? 'Open listings' : f === 'archived' ? 'Archived' : 'All'}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="bg-white/5 border border-white/10 rounded-2xl p-8 text-center">
          <p className="text-slate-300 mb-1">{listings.length === 0 ? 'No listings yet.' : 'No open listings.'}</p>
          <p className="text-sm text-slate-500">Start one when a listing agreement is signed. Relay adds the prep checklist and counts the days to your list date. Already have a list? Use Import CSV (columns like Address, Seller, List price, List date, MLS #).</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {visible.map((l) => {
            const pct = l.tasks_total ? Math.round((l.tasks_done / l.tasks_total) * 100) : 0;
            return (
              <Link
                key={l.id}
                href={`/dashboard/listings/${l.id}`}
                className="block bg-slate-800/50 border border-slate-700 hover:border-slate-500 rounded-lg p-4 transition"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-slate-100 font-semibold break-words">
                      {l.property_address}
                      {l.shared && <span className="ml-2 align-middle text-[10px] uppercase tracking-wider rounded-full bg-blue-500/15 text-blue-300 px-2 py-0.5">From your coordinator</span>}
                      {l.coordinated && <span className="ml-2 align-middle text-[10px] uppercase tracking-wider rounded-full bg-blue-500/15 text-blue-300 px-2 py-0.5">Agent’s listing</span>}
                    </p>
                    <p className="text-xs text-slate-500">
                      {[l.seller_name && `Seller: ${l.seller_name}`, l.agent_name && `Agent: ${l.agent_name}`, money(l.list_price)].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <span className={`text-xs px-2.5 py-0.5 rounded-full border ${STATUS_STYLE[l.status] || STATUS_STYLE.preparing}`}>{LISTING_STATUS_LABEL[l.status] || l.status}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-400">
                  <span>
                    {l.tasks_done}/{l.tasks_total} steps done
                  </span>
                  <span className="w-28 h-1.5 rounded-full bg-slate-700 overflow-hidden" aria-hidden>
                    <span className="block h-full bg-blue-500" style={{ width: `${pct}%` }} />
                  </span>
                  {l.planned_list_date && <span>List date {formatDisplayDate(l.planned_list_date)}</span>}
                  {(l.status === 'active' || l.status === 'under_offer') && daysOnMarket(l.listed_on) !== null && <span>{daysOnMarket(l.listed_on)} days on market</span>}
                  {l.overdue_count > 0 && <span className="text-red-300">{l.overdue_count} overdue</span>}
                  {l.open_offers > 0 && (
                    <span className="text-blue-300">
                      {l.open_offers} open offer{l.open_offers === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {showNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true">
          <form onSubmit={create} className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-slate-800 border border-slate-600 rounded-xl p-6 space-y-3">
            <h2 className="text-lg font-bold text-slate-100">New listing</h2>
            <ManagedStartBanner managed={managed} kind="listing" />
            {aiAvailable && (
              <div data-tour="listing-upload" className="rounded-lg border border-dashed border-slate-600 bg-slate-900/40 p-3">
                <p className="text-sm font-semibold text-slate-200">Start from the listing agreement</p>
                <p className="text-xs text-slate-400 mt-0.5 mb-2">
                  Upload the signed PDF and Relay fills in the address, price, dates and everyone named on it. You review before anything is saved.
                </p>
                <AiReadTips className="mb-2" />
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={reading}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) readAgreement(f);
                    e.target.value = '';
                  }}
                  className="block w-full text-xs text-slate-300 file:mr-3 file:px-3 file:py-1.5 file:rounded-md file:border-0 file:bg-slate-700 file:text-slate-100 file:text-xs"
                />
                {reading && <p className="text-xs text-blue-300 mt-2">Reading {pdfFile?.name}… this takes about 15–30 seconds.</p>}
                {!reading && readMsg && <p className="text-xs text-slate-300 mt-2">{readMsg}</p>}
                {!reading && pdfFile && <p className="text-xs text-slate-500 mt-1">{pdfFile.name} will be saved on the listing under Documents.</p>}
              </div>
            )}
            <div data-tour="listing-address-field">
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Property address *</label>
              <input data-tour="listing-address" className={inputCls} placeholder="123 Main St, Austin, TX 78701" value={form.propertyAddress} onChange={(e) => setForm({ ...form, propertyAddress: e.target.value })} required autoFocus />
            </div>
            {!soloAgentId && <div data-tour="listing-agent-field">
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Listing agent *</label>
              <select className={inputCls} value={form.agentId} onChange={(e) => setForm({ ...form, agentId: e.target.value })}>
                <option value="">Choose the agent who holds this listing</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <button type="button" onClick={() => setPickingAgent(true)} className="mt-1 text-xs text-blue-300 hover:text-blue-200">＋ Add an agent from your contacts or recent deals</button>
              <p className="text-xs text-slate-500 mt-1">The agent the listing belongs to. They are also the agent on the deal if you convert it.</p>
              {(() => {
                const picked = agents.find((a) => a.id === form.agentId);
                if (!picked) return null;
                return picked.email ? (
                  <label data-tour="listing-invite" className="mt-2 flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
                    {agentHasPortal ? (
                      <>
                        <input type="checkbox" checked={skipPortal} onChange={(e) => setSkipPortal(e.target.checked)} className="mt-0.5 accent-blue-500" />
                        <span>{picked.name} already has portal access, so this listing is added to it. Tick to keep this listing off their portal.</span>
                      </>
                    ) : (
                      <>
                        <input type="checkbox" checked={inviteAgent} onChange={(e) => setInviteAgent(e.target.checked)} className="mt-0.5 accent-blue-500" />
                        <span>Give {picked.name} ({picked.email}) portal access to this listing and email them. Leave unticked to decide later (Agents page → Portal access).</span>
                      </>
                    )}
                  </label>
                ) : (
                  <p data-tour="listing-invite" className="mt-2 text-xs text-slate-500">
                    {picked.name} has no email on file, so no portal invite goes out. Add one on the Agents page, then choose their access there.
                  </p>
                );
              })()}
            </div>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Seller name</label>
                <input className={inputCls} placeholder="Full name" value={form.sellerName} onChange={(e) => setForm({ ...form, sellerName: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Seller email</label>
                <input className={inputCls} placeholder="name@email.com" type="email" value={form.sellerEmail} onChange={(e) => setForm({ ...form, sellerEmail: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Seller phone</label>
                <PhoneInput className={inputCls} placeholder="(512) 555-0123" value={form.sellerPhone} onValueChange={(v) => setForm({ ...form, sellerPhone: v })} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">List price</label>
                <MoneyInput className={inputCls} placeholder="450,000" aria-label="List price" value={form.listPrice} onValueChange={(v) => setForm({ ...form, listPrice: v })} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Planned list date</label>
              <input className={inputCls} type="date" value={form.plannedListDate} onChange={(e) => setForm({ ...form, plannedListDate: e.target.value })} />
              <p className="text-xs text-slate-500 mt-1">Checklist due dates count back and forward from this day, and move if you change it.</p>
            </div>
            {templateNames.length > 1 && (
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Checklist to start with</label>
                <select className={inputCls} value={form.templateName} onChange={(e) => setForm({ ...form, templateName: e.target.value })}>
                  {templateNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {form.notes && (
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Notes</label>
                <textarea className={inputCls} rows={4} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
            )}
            {found.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Other people on the agreement</label>
                <div className="space-y-1.5">
                  {found.map((p, i) => (
                    <label key={i} className="flex items-start gap-2 rounded-lg bg-slate-700/40 border border-slate-600/60 px-3 py-2 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={p.include}
                        onChange={(e) => setFound((prev) => prev.map((x, j) => (j === i ? { ...x, include: e.target.checked } : x)))}
                      />
                      <span className="text-sm text-slate-200 min-w-0">
                        <span className="font-medium">{p.name || p.email}</span>
                        <span className="text-slate-400"> · {p.role || 'Contact'}</span>
                        {(p.email || p.phone) && <span className="block text-xs text-slate-400 truncate">{[p.email, p.phone].filter(Boolean).join(' · ')}</span>}
                      </span>
                    </label>
                  ))}
                </div>
                <p className="text-xs text-slate-500 mt-1">Checked people are added to the listing and saved to your Contacts.</p>
              </div>
            )}
            {formError && <p className="text-sm text-red-400">{formError}</p>}
            {dupListing && (
              <div className="rounded-lg border border-amber-700/60 bg-amber-900/20 p-3 text-sm">
                <p className="text-amber-200">{dupListing.message} Is this the same one?</p>
                <div className="flex flex-wrap gap-3 mt-2">
                  {dupListing.id && (
                    <Link href={`/dashboard/listings/${dupListing.id}`} className="px-3 py-1.5 border border-slate-600 hover:border-slate-500 text-slate-200 text-xs font-semibold rounded-lg">
                      Open the existing listing
                    </Link>
                  )}
                  <button type="button" onClick={() => create(null, true)} disabled={saving} className="px-3 py-1.5 text-xs font-semibold text-amber-200 border border-amber-700/60 rounded-lg hover:bg-amber-900/30 disabled:opacity-50">
                    It&apos;s different, add it anyway
                  </button>
                </div>
              </div>
            )}
            <ApplyAutomations category="listing" value={automationIds} onChange={setAutomationIds} />
            {managed.id && <ManagedApproveBox checked={managedOk} onChange={setManagedOk} />}
            {!managed.id && isAgentAcct && <AutoSendBox auto={auto} kind="listing" input={{ address: form.propertyAddress, city: read.city, state: read.state, dealCategory: read.dealCategory, side: 'Seller', keyDate: form.plannedListDate }} />}
            <div className="flex items-center gap-3 pt-1">
              <button type="submit" data-tour="listing-submit" disabled={saving || Boolean(managed.id && !managedOk)} className="px-5 py-2.5 bg-blue-500 text-white text-sm font-semibold rounded-lg disabled:opacity-50">
                {saving ? 'Creating…' : 'Create listing'}
              </button>
              <button type="button" onClick={() => { setShowNew(false); resetNew(); }} className="text-sm text-slate-400 hover:text-slate-200">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
      {pickingAgent && <InvitePersonModal role="agent" pickOnly onClose={() => setPickingAgent(false)} onPick={addPickedAgent} />}
    </div>
  );
}

// A brokerage owner opens on their agents' listings (read-only, with the next step on each); their own listings are one tab away.
export default function ListingsPage() {
  const owner = useBrokerageOwner();
  const [tab, setTab] = useState<'agents' | 'mine'>('agents');
  if (!owner) return <OwnListings />;
  return (
    <div>
      <div className="px-4 md:px-8 pt-4 md:pt-8">
        <h1 className="text-2xl md:text-3xl font-display font-semibold text-slate-100 mb-1">Listings</h1>
        <p className="text-slate-400 mb-4">Everything before the contract, with the next step.</p>
        <div className="flex gap-2 text-sm" role="tablist" aria-label="Whose listings">
          {([['agents', 'Your agents’ listings'], ['mine', 'Your own listings']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`px-3 py-1.5 rounded-full border transition ${tab === id ? 'border-blue-500 text-blue-300 bg-blue-900/20' : 'border-white/10 text-slate-400 hover:text-slate-200'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {tab === 'agents' ? <div className="p-4 md:p-8"><AgentListingsList /></div> : <OwnListings hideTitle />}
    </div>
  );
}
