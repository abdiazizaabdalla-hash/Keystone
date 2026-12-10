import { queueRelaySyncForRequest } from '@/lib/managed/relaySync';
import { parseStates } from './states';
import { supabaseServer as db } from '../supabase';
import { AuthError } from '../auth';
import { addInvitingAgentForCoordinator, addInvitingAgentForListing } from '../coordinatorOnboarding';
import { DEFAULT_PRICING, LISTING_PAYOUT_CENTS, MIN_PAYOUT_CENTS, MANAGED_DEAL_TYPES, type Confirmation, type ConfirmParty, type ManagedCoordinator, type ManagedDealType, type ManagedKind, type ManagedOffer, type ManagedPricing, type PayerType } from './types';
import { planRound, checkAccept, canRequestDifferent } from './offers';
import { effectiveConfirmations, settlementPlan } from './settlement';
import { runSettlement, type PaymentRails } from './payouts';
import { isPayoutDay, nextPayoutDay } from './payoutSchedule';
import { notifyManaged } from './notify';
import { activeAgentIds } from '../oversight';
import { leadToApplication } from './inviteRules';
import { sendCoordinatorInvite } from './inviteEmail';
import { hasAgentRole } from '../privileged';
import { isPaymentOption, splitFee, upfrontPercent, type PaymentOption } from './upfront';

const CENTS = (c: number) => `$${Math.round(c / 100).toLocaleString('en-US')}`;

type Person = { id: string; email?: string | null; user_metadata?: Record<string, unknown> | null; app_metadata?: Record<string, unknown> | null };
const iso = (d: Date) => d.toISOString();
const monthStart = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();

export async function audit(actor: string, action: string, target: string, detail = '') {
  await db.from('managed_audit').insert({ actor, action, target, detail: detail.slice(0, 500) });
}

// ---------- coordinators ----------
type CoordRow = { user_id: string; status: ManagedCoordinator['status']; available: boolean; states: string[]; deal_types: string[]; monthly_capacity: number; years_experience: number; last_assigned_at: string | null };
export const toCoordinator = (r: CoordRow): ManagedCoordinator => ({ userId: r.user_id, status: r.status, available: r.available, states: (r.states || []).map((s) => s.toUpperCase()), dealTypes: (r.deal_types || []).filter((d): d is ManagedDealType => (MANAGED_DEAL_TYPES as string[]).includes(d)), monthlyCapacity: r.monthly_capacity, yearsExperience: r.years_experience, lastAssignedAt: r.last_assigned_at });

export async function monthLoads(now: Date): Promise<Record<string, number>> {
  const { data } = await db.from('managed_requests').select('tc_user_id').not('tc_user_id', 'is', null).neq('status', 'cancelled').gte('assigned_at', monthStart(now));
  const out: Record<string, number> = {};
  for (const r of data || []) out[r.tc_user_id as string] = (out[r.tc_user_id as string] ?? 0) + 1;
  return out;
}
export async function getCoordinator(userId: string) {
  const { data } = await db.from('managed_coordinators').select('*').eq('user_id', userId).maybeSingle();
  return data;
}

// ---------- pricing and payer ----------
export async function pricingFor(payerUserId: string, kind: string = 'transaction'): Promise<ManagedPricing> {
  const { data } = await db.from('managed_pricing').select('fee_cents, payout_cents, retention_cents').eq('payer_user_id', payerUserId).maybeSingle();
  const base: ManagedPricing = data ? { feeCents: data.fee_cents, payoutCents: data.payout_cents, retentionCents: data.retention_cents } : DEFAULT_PRICING;
  // A listing pays the coordinator the listing rate, never more than the fee. An admin can still set one file's price by hand.
  return kind === 'listing' ? { ...base, payoutCents: Math.min(LISTING_PAYOUT_CENTS, base.feeCents), retentionCents: Math.min(base.retentionCents, Math.min(LISTING_PAYOUT_CENTS, base.feeCents)) } : base;
}
/** A brokerage agent is billed through their brokerage owner; everyone else pays for their own files. */
export async function payerFor(user: Person): Promise<{ payerType: PayerType; payerUserId: string; brokerageOwnerId: string | null }> {
  const { data: link } = await db.from('brokerage_links').select('owner_user_id').eq('agent_user_id', user.id).eq('status', 'active').maybeSingle();
  if (link?.owner_user_id) return { payerType: 'brokerage', payerUserId: link.owner_user_id as string, brokerageOwnerId: link.owner_user_id as string };
  return { payerType: 'agent', payerUserId: user.id, brokerageOwnerId: null };
}

// ---------- hand-off ----------
export interface HandOffInput { paymentOption?: PaymentOption; kind: ManagedKind; fileId?: string; city: string; state: string; dealType: string; side?: string; keyDate: string }

export function validateHandOff(i: Partial<HandOffInput>, today: string, opts: { needsFile?: boolean } = {}): string | null {
  if (i.kind !== 'transaction' && i.kind !== 'listing') return 'Choose a transaction or a listing.';
  if ((opts.needsFile ?? true) && !i.fileId) return 'Choose the file to hand off.';
  if (!i.city?.trim()) return 'Enter the city.';
  if (!/^[A-Za-z]{2}$/.test(i.state ?? '')) return 'Use the 2-letter state, like TX.';
  if (!i.dealType || !(MANAGED_DEAL_TYPES as string[]).includes(i.dealType)) return 'Choose a deal type.';
  if (!i.keyDate || !/^\d{4}-\d{2}-\d{2}$/.test(i.keyDate)) return i.kind === 'listing' ? 'Enter the target list date.' : 'Enter the closing date.';
  if (i.keyDate < today) return 'That date has already passed.';
  return null;
}

/** Who may hand a file off: its owner, or the brokerage owner of an agent on their active roster. Pure so it is tested directly. */
export function handOffPath(callerId: string, fileOwnerId: string | null, rosterAgentIds: string[]): 'owner' | 'brokerage' | null {
  if (!fileOwnerId) return null;
  if (fileOwnerId === callerId) return 'owner';
  return rosterAgentIds.includes(fileOwnerId) ? 'brokerage' : null;
}

/** The file stays the agent's own, created with Relay's normal forms. This only adds the managed service on top of it. */
export async function createRequest(user: Person, input: HandOffInput, now = new Date()) {
  // No file yet: the request goes out first and the file is created (from the purchase agreement) once a coordinator accepts.
  const problem = validateHandOff(input, iso(now).slice(0, 10), { needsFile: Boolean(input.fileId) });
  if (problem) throw new AuthError(problem, 422);
  const table = input.kind === 'listing' ? 'listings' : 'transactions';
  const col = input.kind === 'listing' ? 'listing_id' : 'transaction_id';
  let path: ReturnType<typeof handOffPath> | 'self' = 'self';
  let requestedBy = user.id;
  if (input.fileId) {
    const { data: file } = await db.from(table).select('id, tc_user_id').eq('id', input.fileId).maybeSingle();
    if (!file) throw new AuthError('File not found', 404);
    path = handOffPath(user.id, file.tc_user_id as string | null, file.tc_user_id === user.id ? [] : await activeAgentIds(user.id));
    if (!path) throw new AuthError('You can only hand off your own files, or files of agents on your brokerage roster.', 403);
    requestedBy = file.tc_user_id as string;
    const { data: dup } = await db.from('managed_requests').select('id').eq(col, input.fileId).not('status', 'in', '(cancelled,closed)').maybeSingle();
    if (dup) throw new AuthError('This file is already with RelayManaged.', 409);
  }
  // A brokerage owner handing off an agent's file is the payer; the agent stays the file's owner so the coordinator is added to the agent's file.
  const payer = path === 'brokerage' ? { payerType: 'brokerage' as const, payerUserId: user.id, brokerageOwnerId: user.id } : await payerFor(user);
  const pricing = await pricingFor(payer.payerUserId, input.kind);
  // How this file is paid: the hand-off's choice, else the payer's saved preference, else a split deposit.
  const { data: payerUser } = await db.auth.admin.getUserById(payer.payerUserId);
  const saved = payerUser.user?.user_metadata?.managed_payment_option;
  const option: PaymentOption = isPaymentOption(input.paymentOption) ? input.paymentOption : isPaymentOption(saved) ? saved : 'split';
  const upfrontCents = splitFee(pricing.feeCents, option, upfrontPercent()).dueNowCents;
  const base = {
    kind: input.kind, ...(input.fileId ? { [col]: input.fileId } : {}), requested_by: requestedBy, payer_type: payer.payerType, payer_user_id: payer.payerUserId, brokerage_owner_id: payer.brokerageOwnerId,
    city: input.city.trim(), state: input.state.toUpperCase(), deal_type: input.dealType, side: input.side ?? null, key_date: input.keyDate,
    fee_cents: pricing.feeCents, payout_cents: pricing.payoutCents, retention_cents: pricing.retentionCents,
  };
  let ins = await db.from('managed_requests').insert({ ...base, payment_option: option, upfront_cents: upfrontCents }).select('*').single();
  // The database may not have add-managed-upfront.sql yet; the file still goes out, with everything due at closing.
  if (ins.error?.code === '42703' || ins.error?.code === 'PGRST204') ins = await db.from('managed_requests').insert(base).select('*').single();
  const { data: row, error } = ins;
  if (error) throw error;
  await audit(user.email || user.id, 'request.created', row.number, `${input.kind} ${input.city}, ${input.state}${path === 'brokerage' ? ' (by brokerage owner)' : ''}${input.fileId ? '' : ' (file to be created after acceptance)'}`);
  await offerRound(row.id, now);
  return row;
}

// ---------- offers ----------
export async function offerRound(requestId: string, now = new Date()) {
  const { data: r } = await db.from('managed_requests').select('*').eq('id', requestId).single();
  if (!r || r.tc_user_id || ['closed', 'cancelled'].includes(r.status)) return;
  const [{ data: coords }, { data: prev }, loads] = await Promise.all([
    db.from('managed_coordinators').select('*').eq('status', 'active'),
    db.from('managed_offers').select('tc_user_id').eq('request_id', requestId),
    monthLoads(now),
  ]);
  const plan = planRound({ request: { state: r.state, dealType: r.deal_type }, coordinators: (coords || []).map(toCoordinator), loads, previousOffers: (prev || []).map((o) => ({ tcUserId: o.tc_user_id as string })), excluded: r.excluded_tc_ids || [], now });
  if (plan.kind === 'unfilled') {
    // (admins see unfilled files in the Managed admin tab)
    const { count } = await db.from('managed_offers').select('id', { count: 'exact', head: true }).eq('request_id', requestId).eq('status', 'offered');
    if (!count) { await db.from('managed_requests').update({ status: 'unfilled' }).eq('id', requestId); await audit('system', 'request.unfilled', r.number); }
    return;
  }
  await db.from('managed_offers').insert(plan.tcUserIds.map((tc) => ({ request_id: requestId, tc_user_id: tc, payout_cents: r.payout_cents, expires_at: plan.expiresAt })));
  await db.from('managed_requests').update({ status: 'offered' }).eq('id', requestId);
  await audit('system', 'request.offered', r.number, `${plan.tcUserIds.length} coordinators`);
  for (const tc of plan.tcUserIds) await notifyManaged(tc, null, 'invite', `New file offered: ${r.kind} in ${r.city}, ${r.state} · ${CENTS(r.payout_cents)} payout`, '/dashboard/managed');
}

/** Expires stale offers and moves those files on. Run from the cron route and before offers are listed. */
export async function sweepOffers(now = new Date()) {
  const { data: stale } = await db.from('managed_offers').update({ status: 'expired' }).eq('status', 'offered').lte('expires_at', iso(now)).select('request_id');
  for (const id of new Set((stale || []).map((o) => o.request_id as string))) {
    const { data: r } = await db.from('managed_requests').select('tc_user_id,status').eq('id', id).single();
    if (r && !r.tc_user_id && r.status === 'offered') {
      const { count } = await db.from('managed_offers').select('id', { count: 'exact', head: true }).eq('request_id', id).eq('status', 'offered');
      if (!count) await offerRound(id, now);
    }
  }
}

/** What the coordinator may see before accepting: no address, client or brokerage. */
export async function offersFor(tcUserId: string, now = new Date()) {
  await sweepOffers(now);
  const { data } = await db.from('managed_offers').select('id, payout_cents, expires_at, managed_requests!inner(kind, city, state, deal_type, side, key_date, tc_user_id)').eq('tc_user_id', tcUserId).eq('status', 'offered');
  return (data || []).filter((o) => !(o.managed_requests as unknown as { tc_user_id: string | null }).tc_user_id).map((o) => {
    const r = o.managed_requests as unknown as { kind: string; city: string; state: string; deal_type: string; side: string | null; key_date: string };
    return { offerId: o.id as string, expiresAt: o.expires_at as string, payoutCents: o.payout_cents as number, kind: r.kind, city: r.city, state: r.state, dealType: r.deal_type, side: r.side, keyDate: r.key_date };
  });
}

export type AcceptResult = 'ok' | 'gone' | 'expired' | 'not_yours' | 'unavailable' | 'capacity' | 'error';
export async function acceptOffer(offerId: string, user: Person, now = new Date()): Promise<{ result: AcceptResult; requestId?: string }> {
  const { data: offer } = await db.from('managed_offers').select('*').eq('id', offerId).maybeSingle();
  if (!offer || offer.tc_user_id !== user.id) return { result: 'not_yours' };
  // Pure pre-check for a precise message; the database function repeats it under a row lock, which is what decides a race.
  const c = await getCoordinator(user.id);
  const { data: r } = await db.from('managed_requests').select('*').eq('id', offer.request_id).single();
  if (c && r) {
    const loads = await monthLoads(now);
    const pre = checkAccept({ offer: { id: offer.id, requestId: offer.request_id, tcUserId: offer.tc_user_id, status: offer.status, expiresAt: offer.expires_at } as ManagedOffer, requestStatus: r.status, requestAssigned: Boolean(r.tc_user_id), tc: toCoordinator(c), tcUserId: user.id, monthLoad: loads[user.id] ?? 0, now });
    if (!pre.ok) return { result: pre.reason };
  }
  const { data, error } = await db.rpc('managed_accept_offer', { p_offer: offerId, p_tc: user.id });
  if (error) { console.error('managed_accept_offer failed:', error); return { result: 'error' }; }
  if (data !== 'ok') return { result: data as AcceptResult };
  await attachCoordinator(offer.request_id, user);
  await audit(user.email || user.id, 'offer.accepted', r?.number ?? offer.request_id);
  if (r) {
    const hasFile = Boolean(r.transaction_id || r.listing_id);
    const start = r.kind === 'listing' ? `/dashboard/listings?managed=${r.id}` : `/dashboard/transactions/new?managed=${r.id}`;
    await notifyManaged(r.requested_by, user.id, 'invite', hasFile ? `A coordinator accepted ${r.number} in ${r.city}, ${r.state}` : `A coordinator accepted ${r.number}. Upload the ${r.kind === 'listing' ? 'listing' : 'purchase'} agreement to start the file.`, hasFile ? (r.kind === 'listing' ? `/dashboard/listings/${r.listing_id}` : `/dashboard/transactions/${r.transaction_id}`) : start);
  }
  return { result: 'ok', requestId: offer.request_id };
}

export async function declineOffer(offerId: string, user: Person, now = new Date()) {
  const { data: o } = await db.from('managed_offers').update({ status: 'declined' }).eq('id', offerId).eq('tc_user_id', user.id).eq('status', 'offered').select('request_id').maybeSingle();
  if (!o) throw new AuthError('This offer is no longer open.', 409);
  const { count } = await db.from('managed_offers').select('id', { count: 'exact', head: true }).eq('request_id', o.request_id).eq('status', 'offered');
  if (!count) await offerRound(o.request_id as string, now);
}

/** Adds the coordinator to the file the same way Relay's own invitation does, so the exact transaction or listing screen opens for them. */
/** The deposit is billed once, when a coordinator accepts. A zero deposit (testing, or a fee paid wholly at closing) does nothing. Safe to call again. */
export async function collectDeposit(requestId: string, rails: PaymentRails): Promise<{ billed: boolean }> {
  const { data: r } = await db.from('managed_requests').select('*').eq('id', requestId).single();
  const cents = Number(r?.upfront_cents ?? 0);
  if (!r || cents <= 0 || !r.tc_user_id) return { billed: false };
  const claim = await db.from('managed_ledger').insert({ request_id: requestId, kind: 'deposit', idempotency_key: `managed-deposit:${requestId}`, amount_cents: cents });
  if (claim.error) return { billed: false }; // already billed, or being billed
  const res = await rails.invoicePayer({ requestId, payerUserId: r.payer_user_id, description: `RelayManaged deposit: ${await addressOf(r)}`, amountCents: cents, idempotencyKey: `managed-deposit:${requestId}` });
  if (!res.ok) {
    await db.from('managed_ledger').delete().eq('request_id', requestId).eq('kind', 'deposit'); // free the key so a later retry can bill it
    await audit('system', 'deposit.failed', r.number, res.message);
    return { billed: false };
  }
  await db.from('managed_ledger').update({ status: 'settled', stripe_ref: res.invoiceId, settled_at: iso(new Date()) }).eq('request_id', requestId).eq('kind', 'deposit');
  await audit('system', 'deposit.billed', r.number, CENTS(cents));
  await notifyManaged(r.payer_user_id, null, 'invoice', `${r.number}: a coordinator accepted. Your deposit of ${CENTS(cents)} is due now; the rest is due at closing.`, '/dashboard/managed/payments');
  return { billed: true };
}

export async function attachCoordinator(requestId: string, tc: Person) {
  const { data: r } = await db.from('managed_requests').select('*').eq('id', requestId).single();
  if (!r) return;
  const email = (tc.email || '').trim().toLowerCase();
  const { data: owner } = await db.auth.admin.getUserById(r.requested_by);
  if (r.kind === 'listing' && r.listing_id) {
    // The table's unique key is on lower(email), which an upsert cannot target, so look first, then update or insert.
    const row = { listing_id: r.listing_id, email, invited_by: r.requested_by, coordinator_user_id: tc.id, status: 'accepted', accepted_at: iso(new Date()) };
    const { data: have } = await db.from('listing_coordinators').select('id').eq('listing_id', r.listing_id).ilike('email', email).maybeSingle();
    const { error: lcErr } = have ? await db.from('listing_coordinators').update(row).eq('id', have.id) : await db.from('listing_coordinators').insert(row);
    if (lcErr) console.error('managed: could not add the coordinator to the listing:', lcErr.message);
    if (owner.user) await addInvitingAgentForListing({ coordinator: tc, agent: owner.user, listingId: r.listing_id });
  } else if (r.transaction_id) {
    await db.from('transaction_agents').upsert({ transaction_id: r.transaction_id, agent_user_id: tc.id, invited_by: r.requested_by }, { onConflict: 'transaction_id,agent_user_id', ignoreDuplicates: true });
    await db.from('agent_invites').upsert({ transaction_id: r.transaction_id, email, invited_by: r.requested_by, status: 'accepted', accepted_at: iso(new Date()) }, { onConflict: 'transaction_id,email' });
    if (owner.user) await addInvitingAgentForCoordinator({ coordinator: tc, agent: owner.user, transactionId: r.transaction_id });
  } else if (owner.user) {
    await ensureAgentProfile(tc, owner.user);
  }
  queueRelaySyncForRequest(requestId);
}

/** Before the file exists, the coordinator still gets the agent on their Agents list so direct messages work from the start. Never duplicates. */
async function ensureAgentProfile(tc: Person, agent: Person) {
  const email = (agent.email || '').trim().toLowerCase();
  if (!email) return;
  const { data: have } = await db.from('agents').select('id').eq('tc_user_id', tc.id).ilike('email', email).limit(1);
  if (have && have.length) return;
  const name = String((agent.user_metadata as Record<string, unknown> | null | undefined)?.full_name || '').trim() || email;
  const { error } = await db.from('agents').insert({ tc_user_id: tc.id, name, email, flat_fee: 400, commission_percent: 0 });
  if (error) console.error('managed: could not add agent profile (ignored):', error.message);
}

/** The agent created the file (from the purchase agreement) after a coordinator accepted: link it and bring the coordinator in. */
export async function attachFile(user: Person, requestId: string, fileId: string, approved: boolean) {
  const { data: r } = await db.from('managed_requests').select('*').eq('id', requestId).maybeSingle();
  if (!r || r.requested_by !== user.id) throw new AuthError('Not found', 404);
  if (r.transaction_id || r.listing_id) throw new AuthError('This request already has a file.', 409);
  if (!r.tc_user_id || !['assigned', 'in_progress'].includes(r.status)) throw new AuthError('Create the file after a coordinator accepts.', 409);
  const table = r.kind === 'listing' ? 'listings' : 'transactions';
  const col = r.kind === 'listing' ? 'listing_id' : 'transaction_id';
  const { data: file } = await db.from(table).select('id, tc_user_id').eq('id', fileId).maybeSingle();
  if (!file || file.tc_user_id !== user.id) throw new AuthError('File not found', 404);
  const { data: dup } = await db.from('managed_requests').select('id').eq(col, fileId).not('status', 'in', '(cancelled,closed)').maybeSingle();
  if (dup) throw new AuthError('This file is already with RelayManaged.', 409);
  const now = iso(new Date());
  const { error } = await db.from('managed_requests').update({ [col]: fileId, setup_approved_at: approved ? now : null, setup_approved_by: approved ? user.id : null }).eq('id', requestId);
  if (error) throw error;
  const { data: tc } = await db.auth.admin.getUserById(r.tc_user_id as string);
  if (tc.user) await attachCoordinator(requestId, tc.user);
  await audit(user.email || user.id, 'file.attached', r.number, approved ? 'setup approved' : 'setup awaiting approval');
  await notifyManaged(r.tc_user_id as string, user.id, 'invite', `${r.number}: the file is ready${approved ? ' and approved' : ''}`, r.kind === 'listing' ? `/dashboard/listings/${fileId}` : `/dashboard/transactions/${fileId}`);
}

/** The checkmark: the client (agent, or the brokerage paying) confirms the file is set up correctly. */
export async function approveSetup(user: Person, requestId: string) {
  const { data: r } = await db.from('managed_requests').select('*').eq('id', requestId).maybeSingle();
  if (!r || ![r.requested_by, r.payer_user_id].includes(user.id)) throw new AuthError('Not found', 404);
  if (!r.transaction_id && !r.listing_id) throw new AuthError('Create the file first.', 409);
  if (r.setup_approved_at) return;
  await db.from('managed_requests').update({ setup_approved_at: iso(new Date()), setup_approved_by: user.id }).eq('id', requestId);
  await audit(user.email || user.id, 'setup.approved', r.number);
  if (r.tc_user_id) await notifyManaged(r.tc_user_id as string, user.id, 'stage_changed', `${r.number}: the client confirmed the file is set up correctly`, r.kind === 'listing' ? `/dashboard/listings/${r.listing_id}` : `/dashboard/transactions/${r.transaction_id}`);
}
async function detachCoordinator(r: { kind: string; listing_id: string | null; transaction_id: string | null }, tcUserId: string) {
  const { data: u } = await db.auth.admin.getUserById(tcUserId);
  const email = (u.user?.email || '').toLowerCase();
  if (r.kind === 'listing' && r.listing_id) await db.from('listing_coordinators').delete().eq('listing_id', r.listing_id).eq('coordinator_user_id', tcUserId);
  else if (r.transaction_id) {
    await db.from('transaction_agents').delete().eq('transaction_id', r.transaction_id).eq('agent_user_id', tcUserId);
    if (email) await db.from('agent_invites').delete().eq('transaction_id', r.transaction_id).ilike('email', email);
  }
}

/** The file's owner or payer asks for someone else, only before any checklist work has started. */
export async function requestDifferent(requestId: string, user: Person, now = new Date()) {
  const { data: r } = await db.from('managed_requests').select('*').eq('id', requestId).single();
  if (!r || (r.requested_by !== user.id && r.payer_user_id !== user.id)) throw new AuthError('Not found', 404);
  let started = false;
  if (r.transaction_id) { const { count } = await db.from('tasks').select('id', { count: 'exact', head: true }).eq('transaction_id', r.transaction_id).eq('completed', true); started = Boolean(count); }
  if (!canRequestDifferent(r.status, started)) throw new AuthError('Work has already started. Ask the RelayManaged team to reassign this file.', 409);
  await detachCoordinator(r, r.tc_user_id);
  await db.from('managed_requests').update({ tc_user_id: null, assigned_at: null, status: 'submitted', excluded_tc_ids: [...(r.excluded_tc_ids || []), r.tc_user_id] }).eq('id', requestId);
  await audit(user.email || user.id, 'request.rematch', r.number);
  await offerRound(requestId, now);
}

// ---------- closing and money ----------
export async function confirmations(requestId: string): Promise<Confirmation[]> {
  const { data } = await db.from('managed_confirmations').select('party, confirmed_at, auto').eq('request_id', requestId);
  return (data || []).map((c) => ({ party: c.party as ConfirmParty, at: c.confirmed_at as string, auto: c.auto as boolean }));
}

export async function confirmClosing(requestId: string, user: Person, rails: PaymentRails, now = new Date()) {
  const { data: r } = await db.from('managed_requests').select('*').eq('id', requestId).single();
  if (!r) throw new AuthError('Not found', 404);
  const party: ConfirmParty | null = r.tc_user_id === user.id ? 'coordinator' : r.requested_by === user.id || r.payer_user_id === user.id ? 'client' : null;
  if (!party) throw new AuthError('Not found', 404);
  if (!r.tc_user_id || ['closed', 'cancelled', 'unfilled', 'submitted', 'offered'].includes(r.status)) throw new AuthError('This file is not ready to confirm.', 409);
  if (party === 'client' && !(await confirmations(requestId)).some((c) => c.party === 'coordinator')) throw new AuthError('The coordinator confirms delivery first.', 409);
  await db.from('managed_confirmations').upsert({ request_id: requestId, party, confirmed_by: user.id }, { onConflict: 'request_id,party', ignoreDuplicates: true });
  if (r.status === 'assigned' || r.status === 'in_progress') await db.from('managed_requests').update({ status: 'awaiting_confirmation' }).eq('id', requestId);
  await audit(user.email || user.id, `closing.confirmed.${party}`, r.number);
  const fileLink = r.kind === 'listing' ? `/dashboard/listings/${r.listing_id}` : `/dashboard/transactions/${r.transaction_id}`;
  if (party === 'coordinator') { await notifyManaged(r.requested_by, user.id, 'stage_changed', `${r.number}: your coordinator confirmed closing. Please confirm to release payment.`, fileLink); if (r.payer_user_id !== r.requested_by) await notifyManaged(r.payer_user_id, user.id, 'stage_changed', `${r.number}: coordinator confirmed closing. Awaiting confirmation.`, '/dashboard/managed'); }
  return settleIfReady(requestId, rails, now);
}

/** Pays and invoices once, only when both sides (or the automatic client confirmation) are in. Safe to call any number of times. */
export async function settleIfReady(requestId: string, rails: PaymentRails, now = new Date()): Promise<{ settled: boolean; reason?: string; payoutWaiting?: boolean }> {
  const { data: r } = await db.from('managed_requests').select('*').eq('id', requestId).single();
  if (!r) return { settled: false, reason: 'not_found' };
  const confs = effectiveConfirmations(await confirmations(requestId), now, { disputed: r.disputed, paused: r.paused });
  const auto = confs.find((c) => c.party === 'client' && c.auto);
  const { data: ledger } = await db.from('managed_ledger').select('kind, status, amount_cents').eq('request_id', requestId);
  const depositCents = (ledger || []).filter((l) => l.kind === 'deposit' && l.status === 'settled').reduce((n, l) => n + Number(l.amount_cents || 0), 0);
  const plan = settlementPlan({ requestId, payer: r.payer_type, pricing: { feeCents: r.fee_cents, payoutCents: r.payout_cents, retentionCents: r.retention_cents }, confirmations: confs, disputed: r.disputed, alreadyPaid: (ledger || []).filter((l) => l.kind !== 'deposit').length >= 2 && r.status === 'closed', depositCents });
  if (!plan.ready) return { settled: false, reason: plan.reason };
  if (auto) await db.from('managed_confirmations').upsert({ request_id: requestId, party: 'client', auto: true }, { onConflict: 'request_id,party', ignoreDuplicates: true });
  // The unique idempotency key claims the work: a second caller hits the conflict and stops, so the money step runs once.
  const claim = await db.from('managed_ledger').insert([
    { request_id: requestId, kind: 'invoice', idempotency_key: plan.idempotency.invoice, amount_cents: plan.invoiceCents },
    { request_id: requestId, kind: 'payout', idempotency_key: plan.idempotency.payout, amount_cents: plan.payoutCents },
  ]);
  if (claim.error) return { settled: false, reason: 'already_in_progress' };
  const outcome = await runSettlement(rails, plan, { payNow: isPayoutDay(now), requestId, tcUserId: r.tc_user_id, payerUserId: r.payer_user_id, address: await addressOf(r) });
  if (outcome.status === 'failed') {
    await db.from('managed_ledger').update({ status: 'failed', message: outcome.message }).eq('request_id', requestId);
    await db.from('managed_ledger').delete().eq('request_id', requestId).eq('status', 'failed'); // free the keys so a later retry can run; the audit row keeps the history
    await audit('system', 'settlement.failed', r.number, outcome.message);
    return { settled: false, reason: 'failed' };
  }
  const settledAt = iso(now);
  await db.from('managed_ledger').update({ status: 'settled', stripe_ref: outcome.status === 'settled' ? outcome.invoiceId : outcome.invoiceId, settled_at: settledAt }).eq('request_id', requestId).eq('kind', 'invoice');
  if (outcome.status === 'settled') await db.from('managed_ledger').update({ status: 'settled', stripe_ref: outcome.transferId, settled_at: settledAt }).eq('request_id', requestId).eq('kind', 'payout');
  else await db.from('managed_ledger').update({ status: 'waiting', message: outcome.reason }).eq('request_id', requestId).eq('kind', 'payout');
  await db.from('managed_requests').update({ status: 'closed', closed_at: settledAt }).eq('id', requestId);
  await audit('system', 'settlement.done', r.number, outcome.status);
  await notifyManaged(r.payer_user_id, null, 'invoice', `${r.number}: complete. ${CENTS(r.fee_cents)} invoiced for this file.`, '/dashboard/managed');
  await notifyManaged(r.tc_user_id, null, 'invoice', outcome.status === 'settled' ? `${r.number}: complete. ${CENTS(r.payout_cents - r.retention_cents)} is on its way to your Stripe account.` : outcome.reason === 'scheduled' ? `${r.number}: complete. Your ${CENTS(r.payout_cents - r.retention_cents)} payout goes out in the payout run on ${nextPayoutDay(now)}.` : `${r.number}: complete. Connect Stripe to receive your ${CENTS(r.payout_cents - r.retention_cents)} payout.`, '/dashboard/managed');
  return { settled: true, payoutWaiting: outcome.status === 'payout_waiting' };
}
async function addressOf(r: { transaction_id: string | null; listing_id: string | null; city: string }) {
  if (r.transaction_id) { const { data } = await db.from('transactions').select('property_address').eq('id', r.transaction_id).maybeSingle(); if (data?.property_address) return data.property_address as string; }
  if (r.listing_id) { const { data } = await db.from('listings').select('property_address').eq('id', r.listing_id).maybeSingle(); if (data?.property_address) return data.property_address as string; }
  return r.city;
}

/** Payouts that waited for a coordinator to finish Stripe setup. Called from the cron job. */
export async function retryWaitingPayouts(rails: PaymentRails, now = new Date()) {
  if (!isPayoutDay(now)) return 0; // payouts go out every other week
  const { data: waiting } = await db.from('managed_ledger').select('id, request_id, amount_cents, idempotency_key').eq('kind', 'payout').eq('status', 'waiting');
  let paid = 0;
  for (const w of waiting || []) {
    const { data: r } = await db.from('managed_requests').select('tc_user_id').eq('id', w.request_id).single();
    if (!r?.tc_user_id) continue;
    const res = await rails.payCoordinator({ requestId: w.request_id, tcUserId: r.tc_user_id, amountCents: w.amount_cents, idempotencyKey: w.idempotency_key });
    if (res.ok) { await db.from('managed_ledger').update({ status: 'settled', stripe_ref: res.transferId, settled_at: iso(new Date()), message: null }).eq('id', w.id); await audit('system', 'payout.released', w.request_id); paid++; }
  }
  return paid;
}

/** Files where the coordinator has confirmed and the client has gone quiet. The pure rule adds the automatic confirmation when it is due. */
export async function sweepAutoConfirm(rails: PaymentRails, now = new Date()) {
  const { data: open } = await db.from('managed_requests').select('id').eq('status', 'awaiting_confirmation');
  let settled = 0;
  for (const r of open || []) if ((await settleIfReady(r.id as string, rails, now)).settled) settled++;
  return settled;
}

// ---------- admin ----------
export async function setCoordinatorStatus(adminLabel: string, userId: string, status: ManagedCoordinator['status']) {
  const patch: Record<string, unknown> = { status };
  if (status === 'waitlist') patch.waitlisted_at = iso(new Date());
  if (status === 'active') { patch.activated_at = iso(new Date()); patch.available = true; }
  const { error } = await db.from('managed_coordinators').update(patch).eq('user_id', userId);
  if (error) throw error;
  await audit(adminLabel, 'coordinator.status', userId, status);
}
export async function assignManually(adminLabel: string, requestId: string, tcUserId: string) {
  const { data: r } = await db.from('managed_requests').select('*').eq('id', requestId).single();
  const c = await getCoordinator(tcUserId);
  if (!r || !c || c.status !== 'active') throw new AuthError('Only active coordinators can be assigned files.', 409);
  if (['closed', 'cancelled'].includes(r.status)) throw new AuthError('This file is closed.', 409);
  if (r.tc_user_id && r.tc_user_id !== tcUserId) await detachCoordinator(r, r.tc_user_id);
  await db.from('managed_offers').update({ status: 'withdrawn' }).eq('request_id', requestId).eq('status', 'offered');
  await db.from('managed_requests').update({ tc_user_id: tcUserId, status: 'assigned', assigned_at: iso(new Date()) }).eq('id', requestId);
  await db.from('managed_coordinators').update({ last_assigned_at: iso(new Date()) }).eq('user_id', tcUserId);
  const { data: u } = await db.auth.admin.getUserById(tcUserId);
  if (u.user) await attachCoordinator(requestId, u.user);
  await audit(adminLabel, 'request.assigned', r.number, tcUserId);
}
export async function setPricing(adminLabel: string, requestId: string, p: ManagedPricing) {
  if (p.payoutCents > p.feeCents) throw new AuthError('The payout cannot be more than the fee.', 422);
  const { data: kindRow } = await db.from('managed_requests').select('kind').eq('id', requestId).maybeSingle();
  if (kindRow?.kind !== 'listing' && p.payoutCents < MIN_PAYOUT_CENTS) throw new AuthError('The coordinator payout for a transaction cannot be below $190.', 422);
  const { data: r } = await db.from('managed_requests').update({ fee_cents: p.feeCents, payout_cents: p.payoutCents, retention_cents: p.retentionCents }).eq('id', requestId).select('number').single();
  await db.from('managed_offers').update({ payout_cents: p.payoutCents }).eq('request_id', requestId).eq('status', 'offered');
  await audit(adminLabel, 'request.pricing', r?.number ?? requestId, `${p.feeCents}/${p.payoutCents}`);
}
export async function setPayerPricing(adminLabel: string, payerUserId: string, p: ManagedPricing, note: string | null) {
  if (p.payoutCents > p.feeCents) throw new AuthError('The payout cannot be more than the fee.', 422);
  if (p.payoutCents < MIN_PAYOUT_CENTS) throw new AuthError('The coordinator payout for a transaction cannot be below $190.', 422);
  await db.from('managed_pricing').upsert({ payer_user_id: payerUserId, fee_cents: p.feeCents, payout_cents: p.payoutCents, retention_cents: p.retentionCents, note, updated_at: iso(new Date()) });
  await audit(adminLabel, 'pricing.payer', payerUserId, `${p.feeCents}/${p.payoutCents}`);
}
export async function setFlags(adminLabel: string, requestId: string, flags: { disputed?: boolean; paused?: boolean }) {
  const { data: r } = await db.from('managed_requests').update(flags).eq('id', requestId).select('number').single();
  await audit(adminLabel, 'request.flags', r?.number ?? requestId, JSON.stringify(flags));
}
export async function cancelRequest(label: string, requestId: string) {
  const { data: r } = await db.from('managed_requests').select('*').eq('id', requestId).single();
  if (!r || r.status === 'closed') throw new AuthError('A closed file cannot be cancelled.', 409);
  await db.from('managed_offers').update({ status: 'withdrawn' }).eq('request_id', requestId).eq('status', 'offered');
  await db.from('managed_requests').update({ status: 'cancelled' }).eq('id', requestId);
  await audit(label, 'request.cancelled', r.number);
}

// ---------- applications ----------
export async function applyAsCoordinator(user: Person, a: { states: string[]; dealTypes: string[]; capacity: number; years: number; website: string; business: string; bio: string }) {
  const states = parseStates(a.states);
  if (!states.length) throw new AuthError('Enter at least one state, like TX.', 422);
  if (!(a.capacity >= 1 && a.capacity <= 30)) throw new AuthError('Monthly capacity must be between 1 and 30.', 422);
  if (!a.website.trim()) throw new AuthError('Add a link to your business website.', 422);
  const { error } = await db.from('managed_coordinators').upsert({ user_id: user.id, status: 'applied', states, deal_types: a.dealTypes.filter((d) => (MANAGED_DEAL_TYPES as string[]).includes(d)), monthly_capacity: a.capacity, years_experience: Math.max(0, Math.min(60, a.years)), website: a.website.trim().slice(0, 300), business_name: a.business.trim().slice(0, 200), bio: a.bio.trim().slice(0, 2000) }, { onConflict: 'user_id', ignoreDuplicates: true });
  if (error) throw error;
  await audit(user.email || user.id, 'coordinator.applied', user.id);
}

/**
 * Admin approves a Careers lead: creates the coordinator's account (or reuses an existing one), approves them into the network but NOT yet
 * taking files (they switch that on after setup), and emails them a link to set their password. Safe to run again: it re-sends the link.
 */
export async function inviteCoordinatorFromLead(adminLabel: string, leadId: string): Promise<{ email: string; emailSent: boolean; link: string | null; newAccount: boolean }> {
  const { data: lead } = await db.from('managed_leads').select('*').eq('id', leadId).maybeSingle();
  if (!lead || lead.kind !== 'coordinator') throw new AuthError('That application was not found.', 404);
  const email = String(lead.email).trim().toLowerCase();
  const app = leadToApplication((lead.data || {}) as Record<string, string>);
  if (!app.states.length) throw new AuthError('This application has no valid states. Ask the applicant to confirm them.', 422);
  const { data: list } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
  let user = list?.users.find((u) => (u.email || '').toLowerCase() === email) ?? null;
  let newAccount = false;
  if (user && hasAgentRole(user)) throw new AuthError('That email already has an agent or brokerage account.', 409);
  if (!user) {
    const { data: created, error } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: lead.name, phone: lead.phone || '' }, app_metadata: { managed_invited: true } });
    if (error || !created.user) throw new AuthError(error?.message || 'Could not create the account.', 500);
    user = created.user; newAccount = true;
  }
  const { data: existing } = await db.from('managed_coordinators').select('user_id, status').eq('user_id', user.id).maybeSingle();
  if (!existing) {
    const { error } = await db.from('managed_coordinators').insert({ user_id: user.id, status: 'active', available: true, activated_at: iso(new Date()), states: app.states, deal_types: app.dealTypes, monthly_capacity: app.capacity, years_experience: app.years, website: app.website.slice(0, 300), business_name: app.business, bio: app.bio });
    if (error) throw error;
  } else if (existing.status === 'applied' || existing.status === 'waitlist') {
    await db.from('managed_coordinators').update({ status: 'active', available: true, activated_at: iso(new Date()) }).eq('user_id', user.id);
  }
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://relaymanaged.com').replace(/\/$/, '');
  const { data: gen, error: genErr } = await db.auth.admin.generateLink({ type: 'recovery', email, options: { redirectTo: `${appUrl}/auth/reset-password?welcome=1` } });
  const link = gen?.properties?.action_link ?? null;
  if (genErr || !link) throw new AuthError('The account is ready, but the sign-in link could not be created. Try again.', 500);
  const emailSent = await sendCoordinatorInvite({ to: email, name: String(lead.name || ''), link, appUrl });
  await db.from('managed_leads').update({ status: 'invited' }).eq('id', leadId);
  await audit(adminLabel, 'coordinator.invited', email, emailSent ? 'emailed' : 'email failed');
  return { email, emailSent, link: emailSent ? null : link, newAccount };
}

/** Sends payouts that were waiting because the coordinator had not connected Stripe yet. Safe to call any number of times: each payout
 *  uses its original idempotency key, so Stripe returns the first transfer instead of paying twice. `tcUserId` omitted = every coordinator (admin). */
export async function releaseWaitingPayouts(rails: PaymentRails, tcUserId?: string, opts: { force?: boolean; now?: Date } = {}): Promise<{ released: number; stillWaiting: number; failed: number }> {
  // Payouts go out every other week. Only an admin can release outside a payout day.
  if (!opts.force && !isPayoutDay(opts.now ?? new Date())) return { released: 0, stillWaiting: 0, failed: 0 };
  let q = db.from('managed_requests').select('id, number, tc_user_id').eq('status', 'closed');
  if (tcUserId) q = q.eq('tc_user_id', tcUserId);
  const { data: reqs } = await q;
  const byId = new Map((reqs || []).map((r) => [r.id as string, r]));
  if (!byId.size) return { released: 0, stillWaiting: 0, failed: 0 };
  const { data: rows } = await db.from('managed_ledger').select('id, request_id, amount_cents, idempotency_key').eq('kind', 'payout').eq('status', 'waiting').in('request_id', [...byId.keys()]);
  let released = 0, stillWaiting = 0, failed = 0;
  for (const row of rows || []) {
    const r = byId.get(row.request_id as string);
    if (!r?.tc_user_id) continue;
    const res = await rails.payCoordinator({ requestId: row.request_id as string, tcUserId: r.tc_user_id as string, amountCents: row.amount_cents as number, idempotencyKey: row.idempotency_key as string });
    if (res.ok) {
      await db.from('managed_ledger').update({ status: 'settled', stripe_ref: res.transferId, settled_at: iso(new Date()), message: null }).eq('id', row.id);
      await audit('system', 'payout.released', r.number as string, res.transferId);
      await notifyManaged(r.tc_user_id as string, null, 'invoice', `${r.number}: your ${CENTS(row.amount_cents as number)} payout is on its way to your Stripe account.`, '/dashboard/managed/payments');
      released += 1;
    } else if (res.reason === 'tc_not_onboarded' || res.reason === 'platform_balance_low' || res.reason === 'payments_off') stillWaiting += 1;
    else { failed += 1; await db.from('managed_ledger').update({ message: res.message.slice(0, 300) }).eq('id', row.id); }
  }
  return { released, stillWaiting, failed };
}
