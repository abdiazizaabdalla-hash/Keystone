import { NextRequest, NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth';
import { requireIntegrationsOwner } from '@/lib/webhooks/guard';
import { disconnectSlack } from '@/lib/connections/slack';

export async function POST(request: NextRequest) {
  try {
    const user = await requireIntegrationsOwner(request);
    await disconnectSlack(user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Slack disconnect failed:', error);
    return NextResponse.json({ error: 'Could not disconnect' }, { status: 500 });
  }
}
