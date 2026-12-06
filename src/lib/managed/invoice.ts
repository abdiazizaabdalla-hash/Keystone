// A RelayManaged invoice is made when a file closes. It exists on RelayManaged whether or not online payment is switched on yet.
export const INVOICE_DAYS = 14;
export const invoiceNumber = (requestNumber: string) => `INV-${requestNumber}`;
export function dueDate(issuedAt: string, days = INVOICE_DAYS): string {
  const d = new Date(issuedAt); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
}
export type InvoiceState = 'paid' | 'overdue' | 'due';
export function invoiceState(paidAt: string | null | undefined, due: string, today = new Date().toISOString().slice(0, 10)): InvoiceState {
  if (paidAt) return 'paid';
  return due < today ? 'overdue' : 'due';
}
