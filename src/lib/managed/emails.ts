import { supabaseServer } from '../supabase';
import { deliverEmail } from '../agentPortalEmails';
import { INVOICE_FROM_EMAIL } from '../resendClient';
import { escapeHtml } from '../escapeHtml';
import { emailLink } from './links';

// The email copy of a managed bell notification. Best effort: a failed email must never fail an offer, an accept or a payout.
// (On a developer machine the sender key is a placeholder, so these fail quietly and are logged.)
export async function emailManaged(userId: string, title: string, link: string) {
  try {
    const { data } = await supabaseServer.auth.admin.getUserById(userId);
    const to = data.user?.email;
    if (!to) return;
    const html = `<div style="font-family: Georgia, serif; color: #1a1a1a; max-width: 520px; margin: 0 auto;"><h2 style="margin: 0 0 16px;">RelayManaged</h2><p>${escapeHtml(title)}</p><p><a href="${emailLink(link)}" style="color: #b45309;">Open it</a></p></div>`;
    await deliverEmail({ source: 'managed', from: INVOICE_FROM_EMAIL, to, subject: title.slice(0, 120), html, ownerUserId: userId });
  } catch (error) {
    console.error('Managed email failed (ignored):', error);
  }
}
