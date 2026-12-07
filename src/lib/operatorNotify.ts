import { getResendClient, INVOICE_FROM_EMAIL, throwIfSendFailed } from '@/lib/resendClient';
import { escapeHtml } from '@/lib/escapeHtml';
import { SUPPORT_EMAIL } from '@/lib/site';

/**
 * Emails the operator inbox (SUPPORT_EMAIL, relaytransactions@gmail.com by default) when something new happens on RelayManaged:
 * a form lead, a coordinator application, a new hand-off. Best effort: a failed email never fails the action that caused it.
 */
export async function notifyOperator(params: { subject: string; title: string; rows: [string, string | null | undefined][]; replyTo?: string }): Promise<void> {
  try {
    const when = new Date().toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' });
    const rows = params.rows.filter(([, v]) => v).map(([k, v]) => `<p style="margin:0 0 4px;"><strong>${escapeHtml(k)}:</strong> ${escapeHtml(String(v))}</p>`).join('');
    const sent = await getResendClient().emails.send({
      from: INVOICE_FROM_EMAIL,
      to: SUPPORT_EMAIL,
      ...(params.replyTo ? { replyTo: params.replyTo } : {}),
      subject: params.subject,
      html: `<div style="font-family: Georgia, serif; color: #1a1a1a; max-width: 560px;">
        <h2 style="margin:0 0 12px;">${escapeHtml(params.title)}</h2>${rows}
        <p style="margin:12px 0 0;color:#555;">${escapeHtml(when)} (ET). Open the RelayManaged admin to act on it.</p>
      </div>`,
    });
    throwIfSendFailed(sent);
    console.info('Operator notification sent', { to: SUPPORT_EMAIL, from: INVOICE_FROM_EMAIL, subject: params.subject });
  } catch (error) {
    console.error('Failed to send operator notification (non-fatal):', error);
  }
}
