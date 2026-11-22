import { NextRequest, NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase';
import { requireIntegrationsOwner } from '@/lib/webhooks/guard';
import { generateApiKey, MAX_KEYS_PER_USER } from '@/lib/webhooks/core';

export async function GET(request: NextRequest) {
  try {
    const user = await requireIntegrationsOwner(request);
    const { data, error } = await supabaseServer.from('api_keys').select('id, name, key_prefix, last_used_at, created_at').eq('owner_user_id', user.id).is('revoked_at', null).order('created_at', { ascending: false });
    if (error) throw error;
    return NextResponse.json({ keys: data ?? [] });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('List API keys failed:', error);
    return NextResponse.json({ error: 'Failed to load keys' }, { status: 500 });
  }
}

/** Creates a key. The key itself is in this response only; Relay keeps just a hash. */
export async function POST(request: NextRequest) {
  try {
    const user = await requireIntegrationsOwner(request);
    const body = await request.json().catch(() => ({}));
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 80) : '';
    if (!name) return NextResponse.json({ error: 'Give the key a name, such as "Zapier".' }, { status: 400 });
    const { count } = await supabaseServer.from('api_keys').select('id', { count: 'exact', head: true }).eq('owner_user_id', user.id).is('revoked_at', null);
    if ((count ?? 0) >= MAX_KEYS_PER_USER) return NextResponse.json({ error: `You can have up to ${MAX_KEYS_PER_USER} keys. Revoke one first.` }, { status: 400 });
    const k = generateApiKey();
    const { data, error } = await supabaseServer.from('api_keys').insert({ owner_user_id: user.id, name, key_prefix: k.prefix, key_hash: k.hash }).select('id, name, key_prefix, created_at').single();
    if (error) throw error;
    return NextResponse.json({ key: k.key, record: data }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Create API key failed:', error);
    return NextResponse.json({ error: 'Failed to create key' }, { status: 500 });
  }
}
