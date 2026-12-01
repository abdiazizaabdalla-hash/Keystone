import { describe, it, expect } from 'vitest';
import { cleanDealType, canonicalDealType, cleanCustomTypes, cleanChecklistRules, cleanDealWorkflow, matchChecklistRule, dealStateFor, MAX_CHECKLIST_RULES } from '@/lib/dealWorkflow';

const rules = [
  { dealType: null, states: [], templateId: 'baseline' },
  { dealType: 'Short Sale', states: [], templateId: 'ss-any' },
  { dealType: null, states: ['TX'], templateId: 'tx-any' },
  { dealType: 'Short Sale', states: ['TX'], templateId: 'ss-tx' },
];

describe('deal types and checklist rules', () => {
  it('picks the most specific rule', () => {
    expect(matchChecklistRule(rules, { dealType: 'Short Sale', state: 'TX' })?.templateId).toBe('ss-tx');
    expect(matchChecklistRule(rules, { dealType: 'Short Sale', state: 'CA' })?.templateId).toBe('ss-any');
    expect(matchChecklistRule(rules, { dealType: 'Cash', state: 'TX' })?.templateId).toBe('tx-any');
    expect(matchChecklistRule(rules, { dealType: 'Cash', state: 'CA' })?.templateId).toBe('baseline');
  });
  it('ignores case and spacing in the type, and the state case', () => {
    expect(matchChecklistRule(rules, { dealType: '  short   SALE ', state: 'tx' })?.templateId).toBe('ss-tx');
  });
  it('returns nothing when no rule fits, and a deal with no type only meets rules for every type', () => {
    expect(matchChecklistRule([{ dealType: 'Short Sale', states: [], templateId: 'a' }], { dealType: 'Cash', state: 'TX' })).toBeNull();
    expect(matchChecklistRule([{ dealType: 'Short Sale', states: [], templateId: 'a' }], { dealType: null, state: 'TX' })).toBeNull();
    expect(matchChecklistRule([], { dealType: 'Cash', state: 'TX' })).toBeNull();
  });
  it('the earlier rule wins a tie', () => {
    const tied = [{ dealType: 'Cash', states: [], templateId: 'first' }, { dealType: 'Cash', states: [], templateId: 'second' }];
    expect(matchChecklistRule(tied, { dealType: 'Cash', state: null })?.templateId).toBe('first');
  });
  it('cleans deal types', () => {
    expect(cleanDealType('  Short   Sale ')).toBe('Short Sale');
    expect(cleanDealType('')).toBeNull();
    expect(cleanDealType(5)).toBeNull();
    expect(cleanDealType('x'.repeat(100))?.length).toBe(40);
    expect(canonicalDealType('short sale')).toBe('Short Sale');
    expect(canonicalDealType('probate', ['Probate'])).toBe('Probate');
  });
  it('custom types drop duplicates of built-in ones and of each other', () => {
    expect(cleanCustomTypes(['Probate', 'probate', 'cash', ' Land ', 3, ''])).toEqual(['Probate', 'Land']);
    expect(cleanCustomTypes('nope')).toEqual([]);
  });
  it('cleans rules: valid states only, template id required, type spelled as the owner has it', () => {
    const out = cleanChecklistRules([{ dealType: 'probate', states: ['tx', 'ZZ', 'tx'], templateId: ' abc ' }, { dealType: 'Cash', states: [] }, null, 'x'], ['Probate']);
    expect(out).toEqual([{ dealType: 'Probate', states: ['TX'], templateId: 'abc' }]);
  });
  it('caps the number of rules', () => {
    const many = Array.from({ length: MAX_CHECKLIST_RULES + 10 }, (_, i) => ({ dealType: null, states: [], templateId: `t${i}` }));
    expect(cleanChecklistRules(many).length).toBe(MAX_CHECKLIST_RULES);
  });
  it('cleanDealWorkflow tolerates anything', () => {
    expect(cleanDealWorkflow(undefined)).toEqual({ customTypes: [], rules: [] });
    expect(cleanDealWorkflow('x')).toEqual({ customTypes: [], rules: [] });
  });
  it('state comes from the form first, then the address', () => {
    expect(dealStateFor('TX', '1 Main St, Austin, CA 90210')).toBe('TX');
    expect(dealStateFor(undefined, '1 Main St, Austin, TX 78701')).toBe('TX');
    expect(dealStateFor('nope', 'no state here')).toBeNull();
  });
});
