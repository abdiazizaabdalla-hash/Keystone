import { NextRequest, NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth';
import { requireIntegrationsOwner } from '@/lib/webhooks/guard';
import { listSlackChannels } from '@/lib/connections/slack';

export async function GET(request: NextRequest) {
  try {
    const user = await requireIntegrationsOwner(request);
    return NextResponse.json({ channels: await listSlackChannels(user.id) });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not load channels' }, { status: 502 });
  }
}
