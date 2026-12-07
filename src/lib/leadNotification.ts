import { notifyOperator } from '@/lib/operatorNotify';
import { formatPhoneNumber } from '@/lib/formatPhone';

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
