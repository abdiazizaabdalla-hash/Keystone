// Closed beta for Connected accounts (Slack), webhooks and API keys, so nobody lands on a button that cannot work yet
// (for example Slack's install page refusing a workspace before public distribution is switched on).
//
//   INTEGRATIONS_PUBLIC=true                      -> everyone on a plan that includes automation
//   INTEGRATIONS_BETA_EMAILS=a@x.com,b@y.com      -> only these Relay login emails (platform admins always)
//
// Anyone already connected keeps working: events keep posting; only the settings screens and the connect routes are gated.
export function integrationsAvailableFor(email: string | null | undefined, isAdmin = false): boolean {
  if (isAdmin) return true;
  if ((process.env.INTEGRATIONS_PUBLIC || '').trim().toLowerCase() === 'true') return true;
  const e = (email || '').trim().toLowerCase();
  if (!e) return false;
  return (process.env.INTEGRATIONS_BETA_EMAILS || '')
    .split(/[,\s;]+/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)
    .includes(e);
}
