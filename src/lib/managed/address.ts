/** Best-effort city and state from a US street address like "412 Maple Ridge Dr, Austin, TX 78704". Empty strings when it cannot tell. */
export function cityStateFrom(address: string | null | undefined): { city: string; state: string } {
  const m = (address || '').match(/,\s*([^,]+?)\s*,\s*([A-Za-z]{2})\b\s*\d{0,5}(?:-\d{4})?\s*$/);
  return m ? { city: m[1].trim(), state: m[2].toUpperCase() } : { city: '', state: '' };
}
