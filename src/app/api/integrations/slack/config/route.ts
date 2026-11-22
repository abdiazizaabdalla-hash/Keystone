import { NextRequest, NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth';
import { requireIntegrationsOwner } from '@/lib/webhooks/guard';
import { supabaseServer } from '@/lib/supabase';
import { cleanSlackConfig } from '@/lib/connections/slackCore';
import { getSlackAccount } from '@/lib/connections/slack';

// Saves the chosen channel and which events to post.
export async function PUT(request: NextRequest) {
  try {
    const user = await requireIntegrationsOwner(request);
    if (!(await getSlackAccount(user.id))) return NextResponse.json({ error: 'Connect Slack first' }, { status: 400 });
    const config = cleanSlackConfig(await request.json().catch(() => ({})));
    const { error } = await supabaseServer.from('connected_accounts').update({ config, updated_at: new Date().toISOString() }).eq('owner_user_id', user.id).eq('provider', 'slack');
    if (error) throw error;
    return NextResponse.json({ ok: true, config });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Slack config failed:', error);
    return NextResponse.json({ error: 'Could not save' }, { status: 500 });
  }
}
