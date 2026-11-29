import { isFeatureOn } from '../features';
import { supabaseServer } from '../supabase';
import { emitEvent, type EventStore, type EventRow } from './eventCore';
import type { EventType } from './types';

// Database side of the event log: the Supabase store, the owner lookup, and the helper route handlers call.
// Rules and dedupe behaviour are documented in eventCore.ts.
export { emitEvent, buildEventRow } from './eventCore';
export type { NewEvent, EventRow, EventStore } from './eventCore';

/** Hands a freshly recorded event to the owner's webhook endpoints. Never throws; failures just wait for the cron retry. */
async function sendToWebhooks(eventId: string, row: EventRow): Promise<void> {
  try {
    const { queueWebhookDeliveries, attemptDelivery } = await import('../webhooks/store');
    const { notifySlackForEvent } = await import('../connections/slack');
    const slack = () => notifySlackForEvent(row.owner_user_id, row.type, { transactionId: row.transaction_id, listingId: row.listing_id }, row.payload);
    const ids = await queueWebhookDeliveries(row.owner_user_id, {
      id: eventId, type: row.type, occurredAt: new Date().toISOString(), transactionId: row.transaction_id, listingId: row.listing_id, data: row.payload,
    });
    const send = async () => {
      await slack();
      for (const id of ids) await attemptDelivery(id);
    };
    try {
      const { after } = await import('next/server');
      after(send);
    } catch {
      // Not inside a request (a script or a test): leave them queued for the cron job.
    }
  } catch (err) {
    console.error('Webhook hand-off failed:', err);
  }
}

export const supabaseEventStore: EventStore = {
  async insert(row) {
    const { data, error } = await supabaseServer
      .from('transaction_events')
      .upsert(row, { onConflict: 'dedupe_key', ignoreDuplicates: true })
      .select('id');
    if (error) throw error;
    const eventId = data?.[0]?.id as string | undefined;
    if (eventId) await sendToWebhooks(eventId, row);
    return (data?.length ?? 0) > 0;
  },
};

/** Who automation runs for on a deal: the coordinator on it, else the coordinator who owns the deal's agent. */
export async function dealAutomationOwner(transactionId: string): Promise<string | null> {
  const { data } = await supabaseServer.from('transactions').select('tc_user_id, agent_id').eq('id', transactionId).maybeSingle();
  if (!data) return null;
  if (data.tc_user_id) return data.tc_user_id as string;
  const { data: agent } = await supabaseServer.from('agents').select('tc_user_id').eq('id', data.agent_id as string).maybeSingle();
  return (agent?.tc_user_id as string | undefined) ?? null;
}

/** For route handlers: finds the deal's automation owner, then records the event. Inert and cheap when the flag is off. */
export async function emitDealEvent(
  transactionId: string,
  type: EventType,
  payload: Record<string, unknown> = {},
  dedupeKey?: string
): Promise<void> {
  if (!isFeatureOn('automation')) return;
  try {
    const ownerUserId = await dealAutomationOwner(transactionId);
    if (ownerUserId) {
      await emitEvent({ ownerUserId, transactionId, type, payload, dedupeKey }, { store: supabaseEventStore });
      // So a draft email reaches the owner for approval now, not at the next hourly check. (Imported late: instances.ts imports this file.)
      const { runInstancesFor } = await import('./instances');
      await runInstancesFor({ transactionId });
    }
  } catch (err) {
    console.error('Automation event failed:', err);
  }
}
