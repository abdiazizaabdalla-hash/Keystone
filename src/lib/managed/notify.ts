import { supabaseServer } from '../supabase';
import { getMutedTypes } from '../notifications';
import { emailManaged } from './emails';

// In-app bell notifications for the managed service. Reuses Relay's existing notification types so nothing new needs registering:
// 'invite' for offers and matches, 'stage_changed' for closing steps, 'invoice' for money. Never throws: a failed notification
// must not fail an offer, an accept or a payout.
type Kind = 'invite' | 'stage_changed' | 'invoice';

export async function notifyManaged(recipientUserId: string | null | undefined, actorUserId: string | null, kind: Kind, title: string, link: string) {
  if (!recipientUserId) return;
  try {
    if ((await getMutedTypes(recipientUserId)).includes(kind)) return;
    await supabaseServer.from('notifications').insert({ recipient_user_id: recipientUserId, actor_user_id: actorUserId, event_type: kind, title: title.slice(0, 200), link });
    await emailManaged(recipientUserId, title, link);
  } catch (error) {
    console.error('Managed notification failed (ignored):', error);
  }
}
