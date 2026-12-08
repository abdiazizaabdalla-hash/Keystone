// RelayManaged: pure types shared by the pairing, offer and settlement rules. No database access in this folder's pure files.
// Money is whole cents everywhere so nothing is ever rounded.

export type ManagedDealType = 'Resale' | 'New build' | 'Commercial' | 'Land';
export const MANAGED_DEAL_TYPES: ManagedDealType[] = ['Resale', 'New build', 'Commercial', 'Land'];

export type ManagedKind = 'transaction' | 'listing';
export type PayerType = 'brokerage' | 'agent';

export type ManagedStatus = 'submitted' | 'offered' | 'assigned' | 'in_progress' | 'awaiting_confirmation' | 'closed' | 'unfilled' | 'cancelled';

export type TcManagedStatus = 'applied' | 'waitlist' | 'active' | 'paused' | 'declined';

export interface ManagedCoordinator {
  userId: string;
  status: TcManagedStatus;
  available: boolean;
  states: string[];
  dealTypes: ManagedDealType[]; // empty means every type
  monthlyCapacity: number;
  yearsExperience: number;
  lastAssignedAt: string | null;
}

export interface ManagedRequestFacts {
  state: string;
  dealType: ManagedDealType;
}

export interface ManagedOffer {
  id: string;
  requestId: string;
  tcUserId: string;
  status: 'offered' | 'accepted' | 'declined' | 'expired' | 'withdrawn';
  expiresAt: string;
}

export type ConfirmParty = 'coordinator' | 'client';
export interface Confirmation { party: ConfirmParty; at: string; auto?: boolean }

export interface ManagedPricing {
  feeCents: number; // what the payer is invoiced for the file
  payoutCents: number; // what the coordinator is paid
  retentionCents: number; // reserved for the later retention fees; 0 today
}

// The coordinator agreement promises at least this payout per closed transaction. Admin pricing may not go below it.
export const MIN_PAYOUT_CENTS = 19000;
// A listing file pays the coordinator this much (it is lighter work than a transaction). It has no $190 floor.
export const LISTING_PAYOUT_CENTS = 9000;
export const DEFAULT_PRICING: ManagedPricing = { feeCents: 50000, payoutCents: 19000, retentionCents: 0 };
export const OFFER_HOURS = 24;
export const OFFERS_PER_ROUND = 3;
export const AUTO_CONFIRM_BUSINESS_DAYS = 5;
