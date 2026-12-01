// The one place brokerage prices live. Pages, the account summary and the tests all read from here.
// The numbers, the estimate, and what each tier includes. Charging them is in brokerageBilling.ts and the Stripe routes; a brokerage's tier and seats
// are also recorded in brokerage_accounts, so every figure below is the recurring price, not a bill.
export type BrokerageTierId = 'basic' | 'pro';

// Seat pricing: every agent on the roster is one seat, at least 10 seats. The recurring price is seats x the per-agent rate, so ten seats
// is a flat $200 (Basic) or $250 (Pro) and each seat after that adds the same rate. In Stripe that is one graduated price per tier: the
// first 10 flat, then the per-agent rate. `base` is the minimum monthly price, `includedAgents` the minimum seats, `extraAgent` the
// per-agent rate (the same for seats inside and beyond the minimum).
export const BROKERAGE_PRICING: Record<BrokerageTierId, { base: number; includedAgents: number; extraAgent: number }> = {
  basic: { base: 200, includedAgents: 10, extraAgent: 20 },
  pro: { base: 250, includedAgents: 10, extraAgent: 25 },
};

export const dollars = (n: number) => `$${n}`;

/** Agents past the minimum seats, each billed monthly. The minimum seats are paid for whether or not they are filled. */
export function extraAgents(tier: BrokerageTierId, agentCount: number): number {
  return Math.max(0, Math.floor(agentCount) - BROKERAGE_PRICING[tier].includedAgents);
}

/** Estimated recurring monthly price: the per-agent rate times the seats (never fewer than the minimum). */
export function estimatedMonthly(tier: BrokerageTierId, agentCount: number): number {
  const p = BROKERAGE_PRICING[tier];
  return p.base + extraAgents(tier, agentCount) * p.extraAgent;
}

/** Offices above this size are invited to talk to Relay about a custom agreement. */
export const TALK_TO_US_ABOVE_AGENTS = 100;
