// The facts shown on a file tile: what the key date is and how far away it is. Pure, so the wording is tested.
const DAY = 86400000;
const parse = (d: string) => { const t = Date.parse(`${d.slice(0, 10)}T12:00:00Z`); return Number.isNaN(t) ? null : t; };

export function daysUntil(keyDate: string, today: string): number | null {
  const a = parse(keyDate), b = parse(today);
  return a === null || b === null ? null : Math.round((a - b) / DAY);
}
export function relativeDays(n: number | null): string {
  if (n === null) return '';
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
export function keyDateFact(kind: string, keyDate: string, today: string): { label: string; date: string; when: string; urgent: boolean } {
  const n = daysUntil(keyDate, today);
  const t = parse(keyDate);
  const date = t === null ? keyDate : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return { label: kind === 'listing' ? 'List date' : 'Closing', date, when: relativeDays(n), urgent: n !== null && n <= 7 };
}
