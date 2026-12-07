import { getResendClient, INVOICE_FROM_EMAIL, throwIfSendFailed } from '@/lib/resendClient';
import { escapeHtml } from '@/lib/escapeHtml';
import { SUPPORT_EMAIL } from '@/lib/site';

/**
 * Tells the operator inbox (relaytransactions@gmail.com by default) that someone filled in a RelayManaged form: a coordinator applying
 * on Careers, or a consultation request on Contact. Best effort: a failed email must never fail the form, because the lead is already saved.
 */
export async function notifyNewLead(params: { kind: 'coordinator' | 'consultation'; name: string; email: string; fields: Record<string, string> }): Promise<void> {
  try {
    const { kind, name, email, fields } = params;
    const label = kind === 'coordinator' ? 'coordinator interest (Careers)' : 'consultation request (Contact)';
    const when = new Date().toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' });
    const rows = Object.entries(fields).filter(([k, v]) => v && !['name', 'email'].includes(k)).map(([k, v]) => `<p style="margin:0 0 4px;"><strong>${escapeHtml(k.replace(/_/g, ' '))}:</strong> ${escapeHtml(v)}</p>`).join('');
    throwIfSendFailed(await getResendClient().emails.send({
      from: INVOICE_FROM_EMAIL,
      to: SUPPORT_EMAIL,
      replyTo: email,
      subject: `RelayManaged ${kind === 'coordinator' ? 'coordinator interest' : 'consultation request'}: ${name}`,
      html: `<div style="font-family: Georgia, serif; color: #1a1a1a; max-width: 560px;">
        <h2 style="margin:0 0 12px;">New ${escapeHtml(label)}</h2>
        <p style="margin:0 0 4px;"><strong>Name:</strong> ${escapeHtml(name)}</p>
        <p style="margin:0 0 4px;"><strong>Email:</strong> ${escapeHtml(email)}</p>
        ${rows}
        <p style="margin:12px 0 0;color:#555;">${escapeHtml(when)} (ET). It is also saved under Operations, Leads.</p>
      </div>`,
    }));
  } catch (error) {
    console.error('Failed to send new-lead notification (non-fatal):', error);
  }
}
