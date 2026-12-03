// Numbers for the Managed admin Reports tab. Pure: the admin route passes in the rows it already loaded.
export interface ReportRequest { status: string; tc_user_id: string | null; created_at: string; assigned_at: string | null; payout_cents: number; fee_cents: number }
export interface ReportLedger { kind: string; status: string; amount_cents: number }
export interface Report {
  byStatus: Record<string, number>;
  invoicedCents: number;
  paidOutCents: number;
  /** Invoiced minus paid out, for settled lines only. */
  marginCents: number;
  waitingPayoutCents: number;
  avgHoursToAccept: number | null;
  perCoordinator: { tcUserId: string; files: number; closed: number; earnedCents: number }[];
}

export function buildReport(requests: ReportRequest[], ledger: ReportLedger[]): Report {
  const byStatus: Record<string, number> = {};
  for (const r of requests) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
  const sum = (kind: string, status: string) => ledger.filter((l) => l.kind === kind && l.status === status).reduce((s, l) => s + l.amount_cents, 0);
  const invoicedCents = sum('invoice', 'settled');
  const paidOutCents = sum('payout', 'settled');
  const hours = requests.filter((r) => r.assigned_at).map((r) => (Date.parse(r.assigned_at as string) - Date.parse(r.created_at)) / 3_600_000).filter((h) => h >= 0);
  const per = new Map<string, { files: number; closed: number; earnedCents: number }>();
  for (const r of requests) {
    if (!r.tc_user_id || r.status === 'cancelled') continue;
    const p = per.get(r.tc_user_id) ?? { files: 0, closed: 0, earnedCents: 0 };
    p.files += 1;
    if (r.status === 'closed') { p.closed += 1; p.earnedCents += r.payout_cents; }
    per.set(r.tc_user_id, p);
  }
  return {
    byStatus, invoicedCents, paidOutCents, marginCents: invoicedCents - paidOutCents,
    waitingPayoutCents: sum('payout', 'waiting') + sum('payout', 'pending'),
    avgHoursToAccept: hours.length ? Math.round((hours.reduce((a, b) => a + b, 0) / hours.length) * 10) / 10 : null,
    perCoordinator: [...per.entries()].map(([tcUserId, p]) => ({ tcUserId, ...p })).sort((a, b) => b.files - a.files),
  };
}
