import { supabaseServer as db } from '@/lib/supabase';
import { AGREEMENT_TITLE, AGREEMENT_VERSION, agreementEmailText, isCurrentSignature, type SignedAgreement, type LicenseInfo } from './agreement';
import { deliverEmail } from '../agentPortalEmails';
import { INVOICE_FROM_EMAIL } from '../resendClient';
import { escapeHtml } from '../escapeHtml';
import { audit } from './service';

// The signature lives on the person's own account (app_metadata, which only the server can write), so it needs no database change.
export async function readSignature(userId: string): Promise<SignedAgreement | null> {
  const { data } = await db.auth.admin.getUserById(userId);
  const s = (data.user?.app_metadata as Record<string, unknown> | undefined)?.managed_agreement as SignedAgreement | undefined;
  return s && s.name && s.version && s.at ? s : null;
}
export async function hasCurrentSignature(userId: string): Promise<boolean> {
  return isCurrentSignature(await readSignature(userId));
}
export async function recordSignature(userId: string, email: string | null | undefined, name: string, ip: string, licensed: boolean, license: LicenseInfo | null): Promise<SignedAgreement> {
  const { data } = await db.auth.admin.getUserById(userId);
  const meta = (data.user?.app_metadata as Record<string, unknown> | undefined) || {};
  const signed: SignedAgreement = { version: AGREEMENT_VERSION, name, at: new Date().toISOString(), ip: ip.slice(0, 64), licensed, ...(license ? { license } : {}) };
  const { error } = await db.auth.admin.updateUserById(userId, { app_metadata: { ...meta, managed_agreement: signed, managed_agreement_history: [...(Array.isArray(meta.managed_agreement_history) ? meta.managed_agreement_history : []), signed].slice(-10) } });
  if (error) throw error;
  await audit(email || userId, 'agreement.signed', userId, `${AGREEMENT_VERSION} · ${name} · ${license ? `${license.state} ${license.number}` : 'no licence'}`);
  if (email) {
    try {
      const html = `<div style="font-family: Georgia, serif; color: #1a1a1a; max-width: 560px; margin: 0 auto;"><h2 style="margin: 0 0 12px;">RelayManaged</h2><p>Thank you, ${escapeHtml(name)}. This is your copy of the ${escapeHtml(AGREEMENT_TITLE)} you accepted on ${escapeHtml(signed.at)} (version ${escapeHtml(signed.version)}).</p><pre style="white-space: pre-wrap; font-family: inherit; font-size: 13px; line-height: 1.5;">${escapeHtml(agreementEmailText(signed))}</pre></div>`;
      await deliverEmail({ source: 'managed', from: INVOICE_FROM_EMAIL, to: email, subject: 'Your RelayManaged coordinator agreement', html, ownerUserId: userId });
    } catch (e) { console.error('Agreement copy email failed (ignored):', e); }
  }
  return signed;
}
