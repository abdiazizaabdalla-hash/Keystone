import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { v1Owner, V1_DEAL_COLUMNS } from '@/lib/webhooks/v1';

// One of the key owner's own deals, with its steps. 404 for anyone else's deal.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const who = await v1Owner(request);
  if ('response' in who) return who.response;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
  const { data: deal } = await supabaseServer.from('transactions').select(V1_DEAL_COLUMNS).eq('id', id).eq('tc_user_id', who.ownerUserId).maybeSingle();
  if (!deal) return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
  const { data: tasks } = await supabaseServer.from('tasks').select('id, name, completed, due_date').eq('transaction_id', id).order('created_at');
  return NextResponse.json({ deal: { ...deal, steps: tasks ?? [] } });
}
