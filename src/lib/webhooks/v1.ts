import { NextRequest, NextResponse } from 'next/server';
import { ownerFromApiKey } from './store';

export const V1_DEAL_COLUMNS = 'id, property_address, status, acceptance_date, closing_date, created_at';

/** For /api/v1 routes: the key's owner id, or the 401 response to return. Read-only; a key never reaches anyone else's data. */
export async function v1Owner(request: NextRequest): Promise<{ ownerUserId: string } | { response: NextResponse }> {
  const found = await ownerFromApiKey(request.headers.get('authorization'));
  if (!found) return { response: NextResponse.json({ error: 'Missing or invalid API key' }, { status: 401 }) };
  return { ownerUserId: found.ownerUserId };
}
