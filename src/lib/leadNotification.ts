import { notifyOperator } from '@/lib/operatorNotify';
import { formatPhoneNumber } from '@/lib/formatPhone';
import { deliverEmail } from '@/lib/agentPortalEmails';
import { INVOICE_FROM_EMAIL } from '@/lib/resendClient';
import { escapeHtml } from '@/lib/escapeHtml';
import { SUPPORT_EMAIL } from '@/lib/site';

const LABELS: Record<string, string> = { businessWebsite: 'Business website', monthly: 'Transactions per month', capacity: 'Extra capacity per month', years: 'Years of experience', states: 'States', types: 'Transaction types', software: 'Software', independent: 'Operates independently', experience: 'Experience', business: 'Business', company: 'Company', agents: 'Agents', message: 'Message', role: 'I am', phone: 'Phone' };

/** Tells the operator inbox that someone filled in a RelayManaged form (Careers or Contact). Best effort; the lead is already saved. */
export async function notifyNewLead(params: { kind: 'coordinator' | 'consultation'; name: string; email: string; fields: Record<string, string> }): Promise<void> {
  const { kind, name, email, fields } = params;
  await notifyOperator({
    subject: `RelayManaged ${kind === 'coordinator' ? 'coordinator interest' : 'consultation request'}: ${name}`,
    title: `New ${kind === 'coordinator' ? 'coordinator interest (Careers)' : 'consultation request (Contact)'}`,
    replyTo: email,
    rows: [['Name', name], ['Email', email], ...Object.entries(fields).filter(([k]) => !['name', 'email'].includes(k)).map(([k, v]): [string, string] => [LABELS[k] ?? k.replace(/_/g, ' '), k === 'phone' ? formatPhoneNumber(v) : v])],
  });
}

/** Tells the person who filled in the form that it arrived. Best effort: a failed email never fails the submission. */
export async function confirmLeadToApplicant(params: { kind: 'coordinator' | 'consultation'; name: string; email: string }): Promise<void> {
  try {
    const first = escapeHtml(params.name.trim().split(/\s+/)[0] || 'there');
    const body = params.kind === 'coordinator'
      ? 'Thank you for applying to join the RelayManaged coordinator network. We have your application and we review every one. We will be in touch soon.'
      : 'Thank you for reaching out to RelayManaged. We have your request and will contact you soon to set up a time to talk.';
    await deliverEmail({
      source: 'managed',
      from: INVOICE_FROM_EMAIL,
      to: params.email,
      replyTo: SUPPORT_EMAIL,
      subject: params.kind === 'coordinator' ? 'We received your RelayManaged application' : 'We received your RelayManaged request',
      html: `<div style="font-family: Georgia, serif; color: #1a1a1a; max-width: 560px;"><p>Hi ${first},</p><p>${body}</p><p>If you need to add anything, just reply to this email.</p><p style="margin-top:20px;">RelayManaged<br/>relaymanaged.com</p></div>`,
    });
  } catch (error) {
    console.error('Failed to send lead confirmation (non-fatal):', error);
  }
}
