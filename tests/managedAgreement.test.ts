import { describe, it, expect } from 'vitest';
import { AGREEMENT_VERSION, SECTIONS, KEY_TERMS, cleanSignedName, cleanLicense, isCurrentSignature, agreementEmailText } from '../src/lib/managed/agreement';

describe('coordinator agreement', () => {
  it('needs a first and last name', () => {
    expect(cleanSignedName('Tess')).toBeNull();
    expect(cleanSignedName('  Tess   Coordinator ')).toBe('Tess Coordinator');
    expect(cleanSignedName(42)).toBeNull();
    expect(cleanSignedName('AB')).toBeNull();
  });
  it('only the current version counts', () => {
    const base = { name: 'Tess Coordinator', at: '2026-12-08T00:00:00Z', ip: '1.1.1.1', license: { state: 'NY', number: '10401234567', broker: 'Acme Realty' } };
    expect(isCurrentSignature({ ...base, version: AGREEMENT_VERSION })).toBe(true);
    expect(isCurrentSignature({ ...base, version: 'old' })).toBe(false);
    expect(isCurrentSignature(null)).toBe(false);
    expect(isCurrentSignature({ ...base, version: AGREEMENT_VERSION, licensed: true, license: undefined })).toBe(false);
    expect(isCurrentSignature({ ...base, version: AGREEMENT_VERSION, licensed: false, license: undefined })).toBe(true);
  });
  it('checks licence details when someone says they hold a licence', () => {
    expect(cleanLicense({ state: 'ny', number: ' 10401234567 ', broker: 'Acme Realty' })).toEqual({ state: 'NY', number: '10401234567', broker: 'Acme Realty' });
    expect(cleanLicense({ state: 'NEW', number: '123', broker: 'X Y' })).toBeNull();
    expect(cleanLicense({ state: 'NY', number: '', broker: 'Acme' })).toBeNull();
    expect(cleanLicense(null)).toBeNull();
  });
  it('is administrative only, needs no licence, and pays on completion rather than closing', () => {
    const all = JSON.stringify([KEY_TERMS, SECTIONS]);
    expect(all).not.toContain('licensed real estate professionals only');
    expect(all).toContain('A real estate licence is not required');
    expect(all).toContain('does not depend on the sale or purchase closing');
    expect(all).toContain('Clear to Close');
    expect(all).not.toContain('Payment is earned only on closing');
  });
  it('states the agreed pay and 24-month rule', () => {
    const all = JSON.stringify([KEY_TERMS, SECTIONS]);
    expect(all).toContain('$190');
    expect(all).toContain('$90');
    expect(all).toContain('24 months');
    expect(agreementEmailText({ version: AGREEMENT_VERSION, name: 'T C', at: 'x', ip: 'y' })).toContain('Independent Coordinator Agreement');
  });
});
