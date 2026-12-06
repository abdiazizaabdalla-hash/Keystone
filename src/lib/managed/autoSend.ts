import { cityStateFrom } from './address';
import { MANAGED_DEAL_TYPES, type ManagedDealType } from './types';

// When a file is started, RelayManaged sends it to a coordinator on its own. This works out what that send needs from what the AI read
// (the contract or listing agreement), and says what is still missing so the person is only ever asked for that.

export interface SendInput { kind?: 'transaction' | 'listing'; today?: string; address?: string | null; city?: string | null; state?: string | null; dealCategory?: string | null; side?: string | null; keyDate?: string | null }
export interface SendDetails { city: string; state: string; dealType: ManagedDealType; side?: 'Buyer' | 'Seller'; keyDate: string }

export function sendDetails(i: SendInput): { details: SendDetails | null; missing: ('city' | 'state' | 'keyDate')[] } {
  const guess = cityStateFrom(i.address);
  const city = (i.city || guess.city || '').trim();
  const state = (i.state || guess.state || '').trim().toUpperCase().slice(0, 2);
  // A listing agreement often has no list date written in: the listing goes live when it is created, so that is today.
  const keyDate = (i.keyDate || (i.kind === 'listing' ? i.today || new Date().toISOString().slice(0, 10) : '')).trim();
  const missing: ('city' | 'state' | 'keyDate')[] = [];
  if (!city) missing.push('city');
  if (state.length !== 2) missing.push('state');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(keyDate)) missing.push('keyDate');
  if (missing.length) return { details: null, missing };
  const dealType = (MANAGED_DEAL_TYPES as readonly string[]).includes(i.dealCategory || '') ? (i.dealCategory as ManagedDealType) : 'Resale';
  const side = i.side === 'Buyer' || i.side === 'Seller' ? i.side : undefined;
  return { details: { city, state, dealType, ...(side ? { side } : {}), keyDate }, missing: [] };
}
