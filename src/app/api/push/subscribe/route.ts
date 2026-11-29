import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { getUserFromRequest, AuthError } from '@/lib/auth';
import { cleanSubscription, MAX_DEVICES_PER_USER } from '@/lib/push/core';

// The caller's own devices for push notifications. Every row is keyed on the caller's id; an endpoint already saved under
// someone else is re-assigned to the caller (same browser, new login).

export async function POST(request: NextRequest) {
  try {
    const { user } = await getUserFromRequest(request);
    const body = await request.json().catch(() => ({}));
    const sub = cleanSubscription(body?.subscription);
    if (!sub) return NextResponse.json({ error: 'That device could not be registered.' }, { status: 400 });

    const { count } = await supabaseServer.from('push_subscriptions').select('id', { count: 'exact', head: true }).eq('user_id', user.id);
    const { data: existing } = await supabaseServer.from('push_subscriptions').select('id').eq('endpoint', sub.endpoint).maybeSingle();
    if (!existing && (count ?? 0) >= MAX_DEVICES_PER_USER) {
      return NextResponse.json({ error: `You can turn on notifications on up to ${MAX_DEVICES_PER_USER} devices. Turn one off first.` }, { status: 400 });
    }
    const { error } = await supabaseServer.from('push_subscriptions').upsert(
      { user_id: user.id, endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth, user_agent: (request.headers.get('user-agent') || '').slice(0, 200), failures: 0 },
      { onConflict: 'endpoint' }
    );
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Error saving push subscription:', error);
    return NextResponse.json({ error: 'Could not turn on notifications.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await getUserFromRequest(request);
    const body = await request.json().catch(() => ({}));
    const endpoint = typeof body?.endpoint === 'string' ? body.endpoint : '';
    if (!endpoint) return NextResponse.json({ error: 'Missing device.' }, { status: 400 });
    await supabaseServer.from('push_subscriptions').delete().eq('user_id', user.id).eq('endpoint', endpoint);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Error removing push subscription:', error);
    return NextResponse.json({ error: 'Could not turn off notifications.' }, { status: 500 });
  }
}
