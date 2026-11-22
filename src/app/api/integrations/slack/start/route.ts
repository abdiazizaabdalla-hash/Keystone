import { NextRequest, NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth';
import { requireIntegrationsOwner } from '@/lib/webhooks/guard';
import { signOAuthState } from '@/lib/oauthState';
import { buildSlackAuthUrl } from '@/lib/connections/slackCore';
import { slackClientId, slackConfigured } from '@/lib/connections/slack';

// Starts "Connect Slack". Returns the Slack sign-in URL for the browser to go to.
export async function POST(request: NextRequest) {
  try {
    const user = await requireIntegrationsOwner(request);
    if (!slackConfigured()) return NextResponse.json({ error: 'Slack is not set up on this server yet.' }, { status: 503 });
    const redirectUri = `${new URL(request.url).origin}/api/integrations/slack/callback`;
    return NextResponse.json({ url: buildSlackAuthUrl(slackClientId(), redirectUri, signOAuthState(user.id, 'slack')) });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Slack start failed:', error);
    return NextResponse.json({ error: 'Could not start the Slack connection' }, { status: 500 });
  }
}
