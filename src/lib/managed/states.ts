export const US_STATES = ['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'];
/** "TX, OK" -> ['TX','OK']; "all" or "nationwide" -> every state. Anything that is not a state code is dropped. */
export function parseStates(input: string[] | string): string[] {
  const parts = (Array.isArray(input) ? input : input.split(/[\s,]+/)).map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (parts.some((p) => p === 'ALL' || p === 'NATIONWIDE' || p === 'ANY')) return [...US_STATES];
  return [...new Set(parts.filter((p) => US_STATES.includes(p)))];
}
