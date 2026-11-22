import { after } from 'next/server';
import { supabaseServer } from './supabase';
import { getDealPeople } from './dealPeople';
import { brokerageOwnersForAgent, brokerageOwnersForDeal, overseesAgent } from './oversight';

// The notification bell: one row in `notifications` per person per event,
// written here and read back by GET /api/notifications. Every writer in
// the app goes through queueDealNotification, which runs after the
// response is sent and swallows its own errors -- a failed notification
// must never fail (or slow down) the message, checkbox, or upload that
// triggered it.

export type NotificationType =
  | 'message'
  | 'task_completed'
  | 'date_changed'
  | 'document_added'
  | 'stage_changed'
  | 'client_viewed'
  | 'deal_closed'
  | 'deal_started'
  | 'commission'
  | 'invite'
  | 'invoice'
  | 'assistant';

export const NOTIFICATION_TYPES: { type: NotificationType; label: string }[] = [
  { type: 'message', label: 'New messages' },
  { type: 'task_completed', label: 'Checklist steps completed' },
  { type: 'stage_changed', label: 'Stage changes' },
  { type: 'date_changed', label: 'Deadline changes' },
  { type: 'document_added', label: 'New documents' },
  { type: 'client_viewed', label: 'Client opened their progress link' },
  { type: 'deal_started', label: 'New deals and listings in your brokerage' },
  { type: 'deal_closed', label: 'Deals that close (yours, shared with you, or in your brokerage)' },
  { type: 'commission', label: 'Commission invoices and reminders' },
  { type: 'invite', label: 'Invitations to coordinate a deal' },
  { type: 'invoice', label: 'Invoices from your coordinator' },
  { type: 'assistant', label: 'Assistant reminders and drafts waiting for you' },
];

const VALID_TYPES = new Set<string>(NOTIFICATION_TYPES.map((t) => t.type));
export function isNotificationType(value: unknown): value is NotificationType {
  return typeof value === 'string' && VALID_TYPES.has(value);
}

// A burst of events of the same kind on the same deal folds into one
// unread row for this long, so a fast back-and-forth is one "4 new
// messages" row instead of four.
const COALESCE_WINDOW_MS = 15 * 60 * 1000;

/** The only deal events a brokerage owner is notified about (see notifyDeal). */
export const BROKER_EVENT_TYPES: ReadonlySet<NotificationType> = new Set<NotificationType>(['deal_started', 'deal_closed', 'commission']);

export interface DealNotification {
  transactionId: string;
  /** The person who did the thing; never notified about their own action. */
  actorUserId: string | null;
  type: NotificationType;
  title: string;
  body?: string | null;
  /** When set, a recent unread row of this type on this deal is updated instead of adding another. */
  coalesce?: { title: (count: number) => string };
  /** Who should hear about it. Default: everyone on the deal. Private client threads use 'tc' or 'agents'. */
  audience?: 'all' | 'tc' | 'agents';
}

function clip(text: string | null | undefined, max: number): string | null {
  if (!text) return null;
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** Event types this person has muted in the bell's settings (stored on their auth user_metadata). */
export async function getMutedTypes(userId: string): Promise<string[]> {
  try {
    const { data } = await supabaseServer.auth.admin.getUserById(userId);
    const muted = (data.user?.user_metadata as Record<string, unknown> | undefined)?.notification_muted;
    return Array.isArray(muted) ? muted.filter((m): m is string => typeof m === 'string') : [];
  } catch {
    return [];
  }
}

export async function notifyDeal(event: DealNotification): Promise<void> {
  try {
    const { people, address } = await getDealPeople(event.transactionId);
    const audience = event.audience ?? 'all';
    const byId = new Map(people.map((p) => [p.userId, p]));
    const recipients = people
      .filter((p) => (audience === 'all' ? true : audience === 'tc' ? p.side === 'tc' : p.side === 'agent'))
      .map((p) => p.userId)
      .filter((id) => id !== event.actorUserId);

    // The owner of a brokerage the deal's agent has joined can open any file from Collaborate, but is only pushed the moments that
    // matter to them: a new file, a closing, a commission invoice. Not every document, checklist tick, stage move or message.
    const allBrokers = BROKER_EVENT_TYPES.has(event.type) ? await brokerageOwnersForDeal(event.transactionId) : [];
    const brokerIds = allBrokers.filter((id) => id !== event.actorUserId && !recipients.includes(id));
    // Anyone who is the deal's brokerage owner opens it on the owner page, even if they were already on the list as a person on the deal.
    const brokerSet = new Set(allBrokers);
    recipients.push(...brokerIds);
    if (recipients.length === 0) return;

    const body = clip(event.body, 160);
    const titleSuffix = address ? ` · ${address}` : '';

    await Promise.all(
      recipients.map(async (recipientId) => {
        try {
          if ((await getMutedTypes(recipientId)).includes(event.type)) return;

          const link = brokerSet.has(recipientId)
            ? `/dashboard/collaborate/deals/${event.transactionId}`
            : byId.get(recipientId)?.portal === 'agent'
              ? `/agent/transactions/${event.transactionId}`
              : `/dashboard/transactions/${event.transactionId}`;

          if (event.coalesce) {
            const since = new Date(Date.now() - COALESCE_WINDOW_MS).toISOString();
            const { data: existing } = await supabaseServer
              .from('notifications')
              .select('id, event_count')
              .eq('recipient_user_id', recipientId)
              .eq('transaction_id', event.transactionId)
              .eq('event_type', event.type)
              .is('read_at', null)
              .gte('created_at', since)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();
            if (existing) {
              const count = ((existing.event_count as number) || 1) + 1;
              await supabaseServer
                .from('notifications')
                .update({
                  title: `${event.coalesce.title(count)}${titleSuffix}`,
                  body,
                  event_count: count,
                  actor_user_id: event.actorUserId,
                  created_at: new Date().toISOString(),
                })
                .eq('id', existing.id);
              return;
            }
          }

          await supabaseServer.from('notifications').insert({
            recipient_user_id: recipientId,
            actor_user_id: event.actorUserId,
            transaction_id: event.transactionId,
            event_type: event.type,
            title: `${event.title}${titleSuffix}`.slice(0, 200),
            body,
            link,
          });
        } catch (error) {
          console.error('Error writing notification for one recipient:', error);
        }
      })
    );
    // Phone / desktop push for the same people (no-op when push is not set up or nobody installed the app).
    const { pushPending } = await import('./push/store');
    await pushPending(recipients);
  } catch (error) {
    console.error('Error creating deal notification:', error);
  }
}

/** Fire-and-forget for request handlers: runs after the response has been sent. */
export function queueDealNotification(event: DealNotification): void {
  try {
    after(() => notifyDeal(event));
  } catch {
    // `after` can only run inside a request; if it ever isn't, skip rather than throw.
  }
}

/**
 * A new deal or listing was started by an agent in a brokerage: tell the brokerage owner (once, no matter how many people work on it).
 * Never throws and never slows the request down.
 */
export function queueBrokerageNewFile(file: { kind: 'deal' | 'listing'; id: string; agentUserId: string; address: string | null; actorUserId: string | null }): void {
  try {
    after(async () => {
      try {
        const owners = await brokerageOwnersForAgent(file.agentUserId);
        for (const ownerId of owners) {
          if (ownerId === file.actorUserId || !(await overseesAgent(ownerId, file.agentUserId))) continue;
          if ((await getMutedTypes(ownerId)).includes('deal_started')) continue;
          const where = file.address ? ` · ${file.address}` : '';
          await supabaseServer.from('notifications').insert({
            recipient_user_id: ownerId,
            actor_user_id: file.actorUserId,
            transaction_id: file.kind === 'deal' ? file.id : null,
            event_type: 'deal_started',
            title: `${file.kind === 'deal' ? 'New deal started' : 'New listing started'}${where}`.slice(0, 200),
            link: file.kind === 'deal' ? `/dashboard/collaborate/deals/${file.id}` : `/dashboard/collaborate/listings/${file.id}`,
          });
        }
      } catch (error) {
        console.error('New file notification failed:', error);
      }
    });
  } catch {
    // `after` only runs inside a request.
  }
}
