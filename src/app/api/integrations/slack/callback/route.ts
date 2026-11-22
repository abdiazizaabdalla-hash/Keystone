import { NextRequest, NextResponse } from 'next/server';
import { verifyOAuthState } from '@/lib/oauthState';
import { exchangeSlackCode, saveSlackAccount } from '@/lib/connections/slack';

// Where Slack sends the user back. A plain browser redirect with no session, so the user is identified by the signed `state`.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const page = `${origin}/dashboard/settings`;
  const code = searchParams.get('code');
  const stateToken = searchParams.get('state');
  const verified = stateToken ? verifyOAuthState(stateToken) : null;
  // A state minted for Google or QuickBooks must never be accepted here.
  if (searchParams.get('error') || !code || !verified || verified.from !== 'slack') return NextResponse.redirect(`${page}?slack=error#integrations`);
  try {
    const t = await exchangeSlackCode(code, `${origin}/api/integrations/slack/callback`);
    await saveSlackAccount(verified.userId, t);
    return NextResponse.redirect(`${page}?slack=connected#integrations`);
  } catch (error) {
    console.error('Slack callback failed:', error);
    return NextResponse.redirect(`${page}?slack=error#integrations`);
  }
}
