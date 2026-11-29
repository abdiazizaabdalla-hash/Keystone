import { NextRequest, NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase';
import { requireIntegrationsOwner, cleanEvents } from '@/lib/webhooks/guard';
import { buildWebhookBody } from '@/lib/webhooks/core';
import { attemptDelivery } from '@/lib/webhooks/store';

async function ownEndpoint(id: string, userId: string) {
  const { data } = await supabaseServer.from('webhook_endpoints').select('id').eq('id', id).eq('owner_user_id', userId).maybeSingle();
  return Boolean(data);
}

function fail(error: unknown, what: string) {
  if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error(`${what} failed:`, error);
  return NextResponse.json({ error: `Failed to ${what}` }, { status: 500 });
}

/** Turn an endpoint on or off, or change which events it gets. Switching it on clears its failure count. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireIntegrationsOwner(request);
    if (!(await ownEndpoint(id, user.id))) return NextResponse.json({ error: 'Webhook not found' }, { status: 404 });
    const body = await request.json().catch(() => ({}));
    const updates: Record<string, unknown> = {};
    if (typeof body?.enabled === 'boolean') Object.assign(updates, body.enabled ? { enabled: true, failure_count: 0, disabled_reason: null } : { enabled: false, disabled_reason: 'Switched off by you' });
    if ('events' in (body ?? {})) updates.events = cleanEvents(body.events);
    if (!Object.keys(updates).length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });
    const { error } = await supabaseServer.from('webhook_endpoints').update(updates).eq('id', id).eq('owner_user_id', user.id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(error, 'update webhook');
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireIntegrationsOwner(request);
    const { data, error } = await supabaseServer.from('webhook_endpoints').delete().eq('id', id).eq('owner_user_id', user.id).select('id');
    if (error) throw error;
    if (!data?.length) return NextResponse.json({ error: 'Webhook not found' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return fail(error, 'delete webhook');
  }
}

/** Sends a test event to this endpoint right now and reports what it answered. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireIntegrationsOwner(request);
    if (!(await ownEndpoint(id, user.id))) return NextResponse.json({ error: 'Webhook not found' }, { status: 404 });
    const payload = JSON.parse(buildWebhookBody({ id: crypto.randomUUID(), type: 'test', occurredAt: new Date().toISOString(), transactionId: null, listingId: null, data: { message: 'This is a test from Relay.' } }));
    const { data, error } = await supabaseServer.from('webhook_deliveries').insert({ endpoint_id: id, event_type: 'test', payload }).select('id').single();
    if (error) throw error;
    const outcome = await attemptDelivery(data.id as string);
    if (outcome === 'retry') await supabaseServer.from('webhook_deliveries').update({ status: 'failed' }).eq('id', data.id as string); // a test is never retried
    const { data: row } = await supabaseServer.from('webhook_deliveries').select('last_status_code, last_error').eq('id', data.id as string).maybeSingle();
    return NextResponse.json({ outcome, statusCode: row?.last_status_code ?? null, error: row?.last_error ?? null });
  } catch (error) {
    return fail(error, 'send test');
  }
}
