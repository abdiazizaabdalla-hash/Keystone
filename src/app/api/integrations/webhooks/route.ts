import { NextRequest, NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase';
import { requireIntegrationsOwner, cleanEvents } from '@/lib/webhooks/guard';
import { checkWebhookUrl, generateWebhookSecret, MAX_ENDPOINTS_PER_USER } from '@/lib/webhooks/core';
import { EVENT_TYPES } from '@/lib/automation/types';

export async function GET(request: NextRequest) {
  try {
    const user = await requireIntegrationsOwner(request);
    const { data, error } = await supabaseServer.from('webhook_endpoints').select('id, url, events, enabled, failure_count, disabled_reason, created_at').eq('owner_user_id', user.id).order('created_at', { ascending: false });
    if (error) throw error;
    const ids = (data ?? []).map((e) => e.id as string);
    const recent: Record<string, { status: string; event_type: string; last_status_code: number | null; last_error: string | null; created_at: string }[]> = {};
    if (ids.length) {
      const { data: ds } = await supabaseServer.from('webhook_deliveries').select('endpoint_id, status, event_type, last_status_code, last_error, created_at').in('endpoint_id', ids).order('created_at', { ascending: false }).limit(60);
      for (const d of ds ?? []) {
        const list = (recent[d.endpoint_id as string] ??= []);
        if (list.length < 5) list.push(d as never);
      }
    }
    return NextResponse.json({ endpoints: (data ?? []).map((e) => ({ ...e, recent: recent[e.id as string] ?? [] })), eventTypes: EVENT_TYPES });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('List webhooks failed:', error);
    return NextResponse.json({ error: 'Failed to load webhooks' }, { status: 500 });
  }
}

/** Adds an endpoint. The signing secret is in this response only. */
export async function POST(request: NextRequest) {
  try {
    const user = await requireIntegrationsOwner(request);
    const body = await request.json().catch(() => ({}));
    const url = checkWebhookUrl(body?.url);
    if (!url.ok) return NextResponse.json({ error: url.error }, { status: 400 });
    const { count } = await supabaseServer.from('webhook_endpoints').select('id', { count: 'exact', head: true }).eq('owner_user_id', user.id);
    if ((count ?? 0) >= MAX_ENDPOINTS_PER_USER) return NextResponse.json({ error: `You can have up to ${MAX_ENDPOINTS_PER_USER} webhooks. Delete one first.` }, { status: 400 });
    const secret = generateWebhookSecret();
    const { data, error } = await supabaseServer.from('webhook_endpoints').insert({ owner_user_id: user.id, url: url.url, secret, events: cleanEvents(body?.events) }).select('id, url, events, enabled, created_at').single();
    if (error) throw error;
    return NextResponse.json({ secret, endpoint: data }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Create webhook failed:', error);
    return NextResponse.json({ error: 'Failed to create webhook' }, { status: 500 });
  }
}
