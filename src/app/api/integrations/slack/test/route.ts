import { NextRequest, NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth';
import { requireIntegrationsOwner } from '@/lib/webhooks/guard';
import { postToSlack } from '@/lib/connections/slack';
import { slackMessageFor } from '@/lib/connections/slackCore';

// Posts a sample message to the chosen channel.
export async function POST(request: NextRequest) {
  try {
    const user = await requireIntegrationsOwner(request);
    const error = await postToSlack(user.id, slackMessageFor('test', { address: '', payload: {} })!);
    return NextResponse.json({ ok: !error, error });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: 'Could not send the test' }, { status: 500 });
  }
}
