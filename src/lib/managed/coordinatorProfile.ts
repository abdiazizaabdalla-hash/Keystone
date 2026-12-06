// Pure helpers for showing a coordinator to the client they are matched with.
export function coordinatorName(u?: { email?: string | null; user_metadata?: Record<string, unknown> | null } | null): string {
  const full = String(u?.user_metadata?.full_name || '').trim();
  if (full) return full;
  const local = (u?.email || '').split('@')[0].replace(/[._-]+/g, ' ').trim();
  return local ? local.replace(/\b\w/g, (m) => m.toUpperCase()) : 'Your coordinator';
}
export function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || 'TC';
}
export function experienceLabel(years: number): string {
  if (!years || years < 1) return 'New to coordinating';
  return `${years} ${years === 1 ? 'year' : 'years'} of experience`;
}
