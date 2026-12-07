import { parseStates } from './states';
import { MANAGED_DEAL_TYPES, type ManagedDealType } from './types';

/** Turns a saved Careers lead into the coordinator profile an invited account starts with. Pure, so it is tested directly. */
export interface LeadApplication { states: string[]; dealTypes: ManagedDealType[]; capacity: number; years: number; website: string; business: string; bio: string }

const num = (v: unknown, lo: number, hi: number, fallback: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback; };

export function leadToApplication(data: Record<string, string | undefined>): LeadApplication {
  const typesRaw = (data.types || '').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
  const all = !typesRaw.length || typesRaw.includes('all types');
  const dealTypes = all ? [...MANAGED_DEAL_TYPES] : MANAGED_DEAL_TYPES.filter((t) => typesRaw.some((r) => r.includes(t.toLowerCase().split(' ')[0])));
  const site = (data.businessWebsite || '').trim();
  return {
    states: parseStates(data.states || ''),
    dealTypes: dealTypes.length ? dealTypes : [...MANAGED_DEAL_TYPES],
    capacity: num(data.capacity, 1, 30, 5),
    years: num(data.years, 0, 60, 0),
    website: site && !/^https?:\/\//i.test(site) ? `https://${site}` : site,
    business: (data.business || '').trim().slice(0, 200),
    bio: (data.experience || '').trim().slice(0, 2000),
  };
}

export function inviteEmail(p: { name: string; link: string; appUrl: string }): { subject: string; html: string; text: string } {
  const first = (p.name || '').trim().split(/\s+/)[0] || 'there';
  const subject = 'You are approved: set up your RelayManaged account';
  const text = `Hi ${first},\n\nThanks for applying. We reviewed your application and you are approved to join the RelayManaged coordinator network.\n\nSet your password and finish your profile here:\n${p.link}\n\nWhat happens next:\n1. Create your password\n2. Finish your profile and add a photo\n3. Confirm how many files you take each month\n4. Switch on "Start receiving files". Files are offered to you by state and deal type.\n\nThis link works for a limited time. If it has expired, go to ${p.appUrl}/auth/forgot-password and enter this email address to get a new one.\n\nRelayManaged`;
  return { subject, html: '', text };
}
