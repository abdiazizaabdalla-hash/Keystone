import { after } from 'next/server';
import { supabaseServer as db } from '@/lib/supabase';
import { linkSecret, postSigned, relaySiteUrl, type FileSnapshot, type RelayLink } from '@/lib/managed/relayLink';

// RelayManaged is the source of truth for a managed file. When the coordinator has linked a paid Relay account,
// a one-way copy of the file (address, dates, checklist) is sent to their Relay workspace, and refreshed on every change.
// Failures are logged and never block the person doing the work.

export type SyncResult = { ok: boolean; skipped?: string; error?: string; created?: boolean };

/** Builds the copy of a managed file that goes to the coordinator's Relay workspace. Null when there is nothing to send. */
export async function buildSnapshot(requestId: string): Promise<{ snapshot: FileSnapshot; link: RelayLink } | { skipped: string }> {
  const { data: r } = await db.from('managed_requests').select('*').eq('id', requestId).maybeSingle();
  if (!r) return { skipped: 'no request' };
  if (r.kind === 'listing') return { skipped: 'listings stay on RelayManaged for now' };
  if (!r.tc_user_id || !r.transaction_id) return { skipped: 'no file yet' };
  const { data: tc } = await db.auth.admin.getUserById(r.tc_user_id as string);
  const link = (tc.user?.app_metadata as Record<string, unknown> | undefined)?.relay_link as RelayLink | undefined;
  if (!link?.relayUserId) return { skipped: 'coordinator has not linked a Relay account' };
  const { data: tx } = await db.from('transactions').select('*').eq('id', r.transaction_id).maybeSingle();
  if (!tx) return { skipped: 'file not found' };
  const { data: tasks } = await db.from('tasks').select('name, completed, sort_order, due_date').eq('transaction_id', r.transaction_id).order('sort_order');
  const { data: owner } = await db.auth.admin.getUserById(r.requested_by as string);
  const meta = (owner.user?.user_metadata || {}) as Record<string, unknown>;
  const { data: ag } = tx.agent_id ? await db.from('agents').select('name, brokerage, email, phone').eq('id', tx.agent_id).maybeSingle() : { data: null };
  const snapshot: FileSnapshot = {
    managedUserId: r.tc_user_id as string, relayUserId: link.relayUserId, number: String(r.number), kind: 'transaction',
    address: String(tx.property_address || ''), status: String(tx.status || 'Contract Pending'),
    acceptanceDate: tx.acceptance_date ? String(tx.acceptance_date).slice(0, 10) : null, closingDate: tx.closing_date ? String(tx.closing_date).slice(0, 10) : null,
    purchasePrice: Number(tx.purchase_price) > 0 ? Number(tx.purchase_price) : null,
    agent: { name: String(ag?.name || meta.full_name || owner.user?.email || ''), email: String(ag?.email || owner.user?.email || ''), phone: String(ag?.phone || ''), brokerage: String(ag?.brokerage || '') },
    tasks: (tasks || []).map((t, i) => ({ name: String(t.name), completed: t.completed === true, sortOrder: Number(t.sort_order ?? i), dueDate: t.due_date ? String(t.due_date).slice(0, 10) : null })),
  };
  return { snapshot, link };
}

export async function syncRequestToRelay(requestId: string): Promise<SyncResult> {
  const secret = linkSecret();
  if (!secret) return { ok: false, skipped: 'link secret not set' };
  const built = await buildSnapshot(requestId);
  if ('skipped' in built) return { ok: true, skipped: built.skipped };
  const res = await postSigned(`${relaySiteUrl()}/api/managed/relay-link/import-file`, built.snapshot as unknown as Record<string, unknown>, secret);
  if (res.ok) {
    if (res.data.skipped) return { ok: true, skipped: String(res.data.skipped) };
    return { ok: true, created: res.data.created === true };
  }
  const error = res.status === 402 ? 'Your Relay account needs a free trial or paid plan to bring managed files into Relay.' : res.status === 404 ? 'The Relay account is no longer linked.' : 'Could not reach Relay just now.';
  return { ok: false, error };
}

async function syncByTransaction(transactionId: string): Promise<void> {
  try {
    if (!linkSecret()) return;
    const { data: r } = await db.from('managed_requests').select('id').eq('transaction_id', transactionId).not('status', 'in', '(cancelled)').limit(1).maybeSingle();
    if (r?.id) await syncRequestToRelay(r.id as string);
  } catch (e) { console.error('Relay sync failed (ignored):', e); }
}

/** Fire-and-forget for request handlers: after the response is sent. Does nothing unless the file is managed and its coordinator linked Relay. */
export function queueRelaySync(transactionId: string): void {
  try { after(() => syncByTransaction(transactionId)); } catch { void syncByTransaction(transactionId); }
}
export function queueRelaySyncForRequest(requestId: string): void {
  const run = async () => { try { await syncRequestToRelay(requestId); } catch (e) { console.error('Relay sync failed (ignored):', e); } };
  try { after(run); } catch { void run(); }
}

/** Sends every open managed transaction of one coordinator to their Relay workspace (right after linking, and for "Sync now"). */
export async function syncAllForCoordinator(tcUserId: string): Promise<{ sent: number; failed: number; error?: string }> {
  const { data: rows } = await db.from('managed_requests').select('id').eq('tc_user_id', tcUserId).eq('kind', 'transaction').not('transaction_id', 'is', null).not('status', 'in', '(cancelled)');
  let sent = 0, failed = 0, error: string | undefined;
  for (const r of rows || []) {
    const res = await syncRequestToRelay(r.id as string);
    if (res.ok && !res.skipped) sent++; else if (!res.ok) { failed++; error = res.error; }
  }
  return { sent, failed, error };
}
