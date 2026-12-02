import { OFFER_HOURS, OFFERS_PER_ROUND, type ManagedCoordinator, type ManagedOffer, type ManagedRequestFacts } from './types';
import { rank } from './matching';

export type RoundPlan =
  | { kind: 'offer'; tcUserIds: string[]; expiresAt: string }
  | { kind: 'unfilled' };

/** Who to offer next. Never repeats a coordinator who already saw the file or was excluded by the client. */
export function planRound(params: { request: ManagedRequestFacts; coordinators: ManagedCoordinator[]; loads: Record<string, number>; previousOffers: Pick<ManagedOffer, 'tcUserId'>[]; excluded: string[]; now: Date; perRound?: number; hours?: number }): RoundPlan {
  const skip = new Set<string>([...params.excluded, ...params.previousOffers.map((o) => o.tcUserId)]);
  const picks = rank(params.request, params.coordinators, params.loads, skip).slice(0, params.perRound ?? OFFERS_PER_ROUND);
  if (!picks.length) return { kind: 'unfilled' };
  return { kind: 'offer', tcUserIds: picks.map((p) => p.userId), expiresAt: new Date(params.now.getTime() + (params.hours ?? OFFER_HOURS) * 3600000).toISOString() };
}

export type AcceptCheck = { ok: true } | { ok: false; reason: 'gone' | 'expired' | 'not_yours' | 'unavailable' | 'capacity' };

/** The checks the database function repeats under a row lock. First to pass wins; everyone else gets 'gone'. */
export function checkAccept(params: { offer: ManagedOffer; requestStatus: string; requestAssigned: boolean; tc: ManagedCoordinator; tcUserId: string; monthLoad: number; now: Date }): AcceptCheck {
  const { offer, tc } = params;
  if (offer.tcUserId !== params.tcUserId) return { ok: false, reason: 'not_yours' };
  if (offer.status !== 'offered' || params.requestAssigned || params.requestStatus !== 'offered') return { ok: false, reason: 'gone' };
  if (Date.parse(offer.expiresAt) <= params.now.getTime()) return { ok: false, reason: 'expired' };
  if (tc.status !== 'active' || !tc.available) return { ok: false, reason: 'unavailable' };
  if (params.monthLoad >= tc.monthlyCapacity) return { ok: false, reason: 'capacity' };
  return { ok: true };
}

/** A client may ask for a different coordinator only before any work has started. */
export const canRequestDifferent = (status: string, workStarted: boolean) => status === 'assigned' && !workStarted;

/** What a coordinator is allowed to see before accepting. Address, client and brokerage stay hidden. */
export function redactForOffer(r: { kind: string; city: string; state: string; dealType: string; side: string; keyDate: string }, payoutCents: number) {
  return { kind: r.kind, city: r.city, state: r.state, dealType: r.dealType, side: r.side, keyDate: r.keyDate, payoutCents };
}
