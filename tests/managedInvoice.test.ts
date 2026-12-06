import { describe, expect, it } from 'vitest';
import { dueDate, invoiceNumber, invoiceState } from '@/lib/managed/invoice';

describe('managed invoice', () => {
  it('numbers and dates it', () => {
    expect(invoiceNumber('RM-1043')).toBe('INV-RM-1043');
    expect(dueDate('2026-12-01T10:00:00Z')).toBe('2026-12-15');
  });
  it('is paid, due or overdue', () => {
    expect(invoiceState('2026-12-02', '2026-12-15', '2026-12-20')).toBe('paid');
    expect(invoiceState(null, '2026-12-15', '2026-12-10')).toBe('due');
    expect(invoiceState(null, '2026-12-15', '2026-12-16')).toBe('overdue');
  });
});
