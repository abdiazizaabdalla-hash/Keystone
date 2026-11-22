import { NextRequest, NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth';
import { requireIntegrationsOwner } from '@/lib/webhooks/guard';
import { getSlackAccount, slackConfigured } from '@/lib/connections/slack';
import { cleanSlackConfig, SLACK_EVENT_CHOICES } from '@/lib/connections/slackCore';

export async function GET(request: NextRequest) {
  try {
    const user = await requireIntegrationsOwner(request);
    const acct = await getSlackAccount(user.id);
    return NextResponse.json({
      available: slackConfigured(),
      connected: Boolean(acct),
      needsReconnect: acct?.status === 'needs_reconnect',
      workspace: acct?.display_name ?? null,
      config: cleanSlackConfig(acct?.config),
      eventChoices: SLACK_EVENT_CHOICES,
    });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Slack status failed:', error);
    return NextResponse.json({ error: 'Could not load Slack' }, { status: 500 });
  }
}
