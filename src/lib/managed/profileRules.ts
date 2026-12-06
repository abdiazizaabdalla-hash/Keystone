// Validation for the profile form. Pure so it can be tested; links must be https so nothing odd is ever shown as a link or picture.
export interface ProfileInput { fullName: string; businessName: string; phone: string; bio: string; website: string; years: number; photoUrl?: string }
export type ProfileResult = { ok: true; value: ProfileInput } | { ok: false; error: string };

const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const httpsOrEmpty = (v: string) => v === '' || /^https:\/\/[^\s]+$/i.test(v);

export function cleanProfile(b: Record<string, unknown>): ProfileResult {
  const fullName = clean(b.fullName, 120);
  if (!fullName) return { ok: false, error: 'Add your name.' };
  const website = clean(b.website, 300);
  if (!httpsOrEmpty(website)) return { ok: false, error: 'The website link must start with https://' };
  const photoUrl = b.photoUrl === undefined ? undefined : clean(b.photoUrl, 500);
  if (photoUrl !== undefined && !httpsOrEmpty(photoUrl)) return { ok: false, error: 'The photo link must start with https://' };
  const years = Math.max(0, Math.min(60, Math.round(Number(b.years) || 0)));
  return { ok: true, value: { fullName, businessName: clean(b.businessName, 120), phone: clean(b.phone, 40), bio: clean(b.bio, 2000), website, years, ...(photoUrl !== undefined ? { photoUrl } : {}) } };
}
