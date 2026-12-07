import { describe, expect, it } from 'vitest';
import { validate } from '@/lib/managed-site/leads';

const base = { name: 'Pat', email: 'pat@example.com', phone: '(512) 555-0123', businessWebsite: 'https://pat.com', years: '6', monthly: '40', capacity: '5', states: 'TX, OK', independent: 'Yes, fully independent', experience: 'Ten years.' };

describe('coordinator interest form validation', () => {
  it('accepts a normal application with no transaction types', () => { expect(validate('coordinator', base)).toEqual({}); });
  it('accepts large monthly volumes, such as a team', () => { expect(validate('coordinator', { ...base, monthly: '250', capacity: '120' })).toEqual({}); });
  it('rejects absurd numbers and negative numbers', () => { expect(validate('coordinator', { ...base, monthly: '99999' }).monthly).toBeTruthy(); expect(validate('coordinator', { ...base, years: '-1' }).years).toBeTruthy(); });
  it('accepts All types or a list, rejects unknown types and states', () => {
    expect(validate('coordinator', { ...base, types: 'All types' })).toEqual({});
    expect(validate('coordinator', { ...base, types: 'Resale, Commercial' })).toEqual({});
    expect(validate('coordinator', { ...base, types: 'Bogus' }).types).toBeTruthy();
    expect(validate('coordinator', { ...base, states: 'ZZ' }).states).toBeTruthy();
  });
});
