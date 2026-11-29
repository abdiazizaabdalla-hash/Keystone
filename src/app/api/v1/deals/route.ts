import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { v1Owner, V1_DEAL_COLUMNS } from '@/lib/webhooks/v1';

// Public API, read-only. `Authorization: Bearer rly_live_...`. Lists the key owner's own deals, newest first.
export async function GET(request: NextRequest) {
  const who = await v1Owner(request);
  if ('response' in who) return who.response;
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get('limit')) || 50, 1), 100);
  const { data, error } = await supabaseServer.from('transactions').select(V1_DEAL_COLUMNS).eq('tc_user_id', who.ownerUserId).order('created_at', { ascending: false }).limit(limit);
  if (error) return NextResponse.json({ error: 'Failed to load deals' }, { status: 500 });
  return NextResponse.json({ deals: data ?? [] });
}
