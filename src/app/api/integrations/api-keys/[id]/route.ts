import { NextRequest, NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase';
import { requireIntegrationsOwner } from '@/lib/webhooks/guard';

/** Revokes one of the caller's own keys. It stops working immediately. */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const user = await requireIntegrationsOwner(request);
    const { data, error } = await supabaseServer.from('api_keys').update({ revoked_at: new Date().toISOString() }).eq('id', id).eq('owner_user_id', user.id).is('revoked_at', null).select('id');
    if (error) throw error;
    if (!data?.length) return NextResponse.json({ error: 'Key not found' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Revoke API key failed:', error);
    return NextResponse.json({ error: 'Failed to revoke key' }, { status: 500 });
  }
}
