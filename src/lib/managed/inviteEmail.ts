import { getResendClient, INVOICE_FROM_EMAIL, throwIfSendFailed } from '@/lib/resendClient';
import { escapeHtml } from '@/lib/escapeHtml';
import { SUPPORT_EMAIL } from '@/lib/site';
import { inviteEmail } from './inviteRules';

/** Emails an approved coordinator their set-password link. Returns false (never throws) if the email could not be sent. */
export async function sendCoordinatorInvite(p: { to: string; name: string; link: string; appUrl: string }): Promise<boolean> {
  try {
    const m = inviteEmail(p);
    const first = escapeHtml((p.name || '').trim().split(/\s+/)[0] || 'there');
    const html = `<div style="font-family: Arial, Helvetica, sans-serif; color:#0f172a; max-width:540px; margin:0 auto; padding:24px;">
      <h2 style="margin:0 0 12px;">You are approved, ${first}</h2>
      <p style="margin:0 0 16px; line-height:1.5;">Thanks for applying. We reviewed your application and you are approved to join the RelayManaged coordinator network.</p>
      <p style="margin:0 0 20px;"><a href="${escapeHtml(p.link)}" style="display:inline-block; background:#2563eb; color:#ffffff; text-decoration:none; font-weight:600; padding:12px 22px; border-radius:8px;">Set your password and get started</a></p>
      <p style="margin:0 0 6px; font-weight:600;">What happens next</p>
      <ol style="margin:0 0 16px; padding-left:20px; line-height:1.6;"><li>Create your password</li><li>Finish your profile and add a photo</li><li>Confirm how many files you take each month</li><li>Switch on &ldquo;Start receiving files&rdquo;. Files are offered to you by state and deal type.</li></ol>
      <p style="margin:0 0 6px; color:#475569; font-size:13px;">This link works for a limited time. If it has expired, go to <a href="${escapeHtml(p.appUrl)}/auth/forgot-password">${escapeHtml(p.appUrl)}/auth/forgot-password</a> and enter this email address to get a new one.</p>
      <p style="margin:16px 0 0; color:#475569; font-size:13px;">Questions? Reply to this email or write to ${escapeHtml(SUPPORT_EMAIL)}.</p>
    </div>`;
    throwIfSendFailed(await getResendClient().emails.send({ from: INVOICE_FROM_EMAIL, to: p.to, replyTo: SUPPORT_EMAIL, subject: m.subject, html, text: m.text }));
    return true;
  } catch (error) {
    console.error('Failed to send coordinator invite (non-fatal):', error);
    return false;
  }
}
