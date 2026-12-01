import { isStateCode, stateFromAddress } from './usStates';

// Deal types and the checklist rules that use them. A coordinator tags each deal with a type (Short Sale, REO, Cash...) and sets
// rules like "Short Sale in TX uses my Short Sale TX checklist". New deals pick the matching checklist on their own; a person can
// still choose another one. No database in here, so it can be tested on its own.

export const BUILT_IN_DEAL_TYPES = ['Conventional', 'Cash', 'FHA', 'VA', 'Short Sale', 'REO / Bank-Owned', 'New Construction', 'Investor'] as const;
export const MAX_CUSTOM_DEAL_TYPES = 20;
export const MAX_DEAL_TYPE_LENGTH = 40;
export const MAX_CHECKLIST_RULES = 50;

export interface ChecklistRule {
  /** null = any deal type */
  dealType: string | null;
  /** empty = any state */
  states: string[];
  /** 'baseline' or the id of one of the owner's custom checklist templates */
  templateId: string;
}

export interface DealWorkflowSettings {
  customTypes: string[];
  rules: ChecklistRule[];
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** A deal type typed or sent by a client, cleaned up. Empty or not text means no type. */
export function cleanDealType(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const t = value.trim().replace(/\s+/g, ' ').slice(0, MAX_DEAL_TYPE_LENGTH);
  return t || null;
}

/** Same type, ignoring case and spacing. Returns the spelling the owner uses (built-in or custom) or the cleaned input. */
export function canonicalDealType(value: unknown, customTypes: string[] = []): string | null {
  const t = cleanDealType(value);
  if (!t) return null;
  const all = [...BUILT_IN_DEAL_TYPES, ...customTypes];
  return all.find((x) => norm(x) === norm(t)) ?? t;
}

export function cleanCustomTypes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>(BUILT_IN_DEAL_TYPES.map(norm));
  const out: string[] = [];
  for (const item of raw) {
    const t = cleanDealType(item);
    if (!t || seen.has(norm(t))) continue;
    seen.add(norm(t));
    out.push(t);
    if (out.length >= MAX_CUSTOM_DEAL_TYPES) break;
  }
  return out;
}

export function cleanChecklistRules(raw: unknown, customTypes: string[] = []): ChecklistRule[] {
  if (!Array.isArray(raw)) return [];
  const out: ChecklistRule[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as { dealType?: unknown; states?: unknown; templateId?: unknown };
    if (typeof r.templateId !== 'string' || !r.templateId.trim()) continue;
    const states = Array.isArray(r.states)
      ? [...new Set(r.states.filter((s): s is string => typeof s === 'string').map((s) => s.trim().toUpperCase()).filter(isStateCode))]
      : [];
    out.push({ dealType: canonicalDealType(r.dealType, customTypes), states, templateId: r.templateId.trim() });
    if (out.length >= MAX_CHECKLIST_RULES) break;
  }
  return out;
}

export function cleanDealWorkflow(raw: unknown): DealWorkflowSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { customTypes?: unknown; rules?: unknown };
  const customTypes = cleanCustomTypes(r.customTypes);
  return { customTypes, rules: cleanChecklistRules(r.rules, customTypes) };
}

/**
 * The rule that applies to a deal: its type and state must both fit (a rule with no type or no states fits any). The most specific
 * wins (type and state, then type, then state, then a rule for every deal); the earlier rule breaks a tie.
 */
export function matchChecklistRule(rules: ChecklistRule[], deal: { dealType?: string | null; state?: string | null }): ChecklistRule | null {
  const type = deal.dealType ? norm(deal.dealType) : '';
  const state = (deal.state || '').toUpperCase();
  let best: ChecklistRule | null = null;
  let bestScore = -1;
  for (const r of rules) {
    if (r.dealType && norm(r.dealType) !== type) continue;
    if (r.states.length > 0 && !r.states.includes(state)) continue;
    const score = (r.dealType ? 2 : 0) + (r.states.length > 0 ? 1 : 0);
    if (score > bestScore) { best = r; bestScore = score; }
  }
  return best;
}

/** Whether an email rule applies to a deal: a rule with no types fits every deal; otherwise the deal's type must be listed. */
export function ruleFitsDealType(ruleTypes: string[] | null | undefined, dealType: string | null | undefined): boolean {
  if (!ruleTypes || ruleTypes.length === 0) return true;
  if (!dealType) return false;
  return ruleTypes.some((t) => norm(t) === norm(dealType));
}

/** The state a deal is in: the one chosen, else guessed from the address. */
export function dealStateFor(propertyState: unknown, propertyAddress: unknown): string | null {
  if (typeof propertyState === 'string' && isStateCode(propertyState)) return propertyState;
  return stateFromAddress(typeof propertyAddress === 'string' ? propertyAddress : null);
}
