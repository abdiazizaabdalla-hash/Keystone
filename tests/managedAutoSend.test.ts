import { describe, expect, it } from 'vitest';
import { sendDetails } from '@/lib/managed/autoSend';

describe('sendDetails', () => {
  it('fills everything from the AI read and the address', () => {
    const r = sendDetails({ address: '412 Maple Ridge Dr, Austin, TX 78704', dealCategory: 'New build', side: 'Buyer', keyDate: '2026-12-26' });
    expect(r.missing).toEqual([]);
    expect(r.details).toEqual({ city: 'Austin', state: 'TX', dealType: 'New build', side: 'Buyer', keyDate: '2026-12-26' });
  });
  it('prefers what the AI read over a guess from the address, and defaults to Resale', () => {
    expect(sendDetails({ address: '1 A St, Waco, TX', city: 'Austin', state: 'tx', keyDate: '2027-01-02' }).details).toMatchObject({ city: 'Austin', state: 'TX', dealType: 'Resale' });
  });
  it('asks only for what is missing', () => {
    expect(sendDetails({ address: '100 Test Address', keyDate: '' }).missing).toEqual(['city', 'state', 'keyDate']);
    expect(sendDetails({ address: '9 B Rd, Kyle, TX 78640', keyDate: '' }).missing).toEqual(['keyDate']);
  });
  it('a listing with no list date goes live today', () => {
    const r = sendDetails({ kind: 'listing', today: '2026-12-06', address: '34 Prairie Wind Dr, Buda, TX 78610', keyDate: '' });
    expect(r.missing).toEqual([]);
    expect(r.details?.keyDate).toBe('2026-12-06');
    expect(sendDetails({ kind: 'transaction', address: '34 Prairie Wind Dr, Buda, TX 78610', keyDate: '' }).missing).toEqual(['keyDate']);
  });
});
