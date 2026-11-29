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
  // `why` is a short fixed word (never Slack's raw text) so the settings page can say what went wrong.
  const fail = (why: string) => NextResponse.redirect(`${page}?slack=error&why=${why}#integrations`);
  if (searchParams.get('error')) return fail('denied');
  if (!code) return fail('nocode');
  if (!verified || verified.from !== 'slack') return fail('state');
  let t;
  try {
    t = await exchangeSlackCode(code, `${origin}/api/integrations/slack/callback`);
  } catch (error) {
    console.error('Slack exchange failed:', error);
    const m = error instanceof Error ? error.message : '';
    return fail(/bad_redirect_uri/.test(m) ? 'redirect' : /invalid_client|bad_client_secret/.test(m) ? 'client' : /invalid_code|code_already_used/.test(m) ? 'code' : 'exchange');
  }
  try {
    await saveSlackAccount(verified.userId, t);
    return NextResponse.redirect(`${page}?slack=connected#integrations`);
  } catch (error) {
    console.error('Slack save failed:', error);
    return fail('save');
  }
}
