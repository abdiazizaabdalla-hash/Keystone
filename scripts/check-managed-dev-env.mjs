// Runs before `npm run dev:managed` and `npm run seed:managed-dev`.
// RelayManaged is tested against its OWN Supabase project (relaymanaged-dev), never the live Relay database.
// This is an allow-list: it only starts when the database is exactly relaymanaged-dev, and it also refuses
// to start if the live project or relay-test appears anywhere in the environment.
import nextEnv from '@next/env';

nextEnv.loadEnvConfig(process.cwd(), true);

const DEV_URL = 'https://aivkspujmygjmssnrydm.supabase.co';
const DEV_REF = 'aivkspujmygjmssnrydm';
const FORBIDDEN = [
  { ref: 'vjfttwkiaqrfaygrrrzf', name: 'the LIVE Relay database (keystone)' },
  { ref: 'bmuaxlcaqqifybgheqiq', name: 'the relay-test database' },
];

const problems = [];
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (url !== DEV_URL) problems.push(`NEXT_PUBLIC_SUPABASE_URL is "${url ?? '(not set)'}". It must be exactly ${DEV_URL} (relaymanaged-dev).`);
if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) problems.push('NEXT_PUBLIC_SUPABASE_ANON_KEY is missing (use the legacy "anon" key of relaymanaged-dev).');
if (!process.env.SUPABASE_SERVICE_ROLE_KEY) problems.push('SUPABASE_SERVICE_ROLE_KEY is missing (use the legacy "service_role" key of relaymanaged-dev).');

// Look at every value, not just the Supabase ones: a live database address hiding in any variable is a stop.
for (const [k, v] of Object.entries(process.env)) {
  if (typeof v !== 'string') continue;
  for (const f of FORBIDDEN) if (v.includes(f.ref)) problems.push(`${k} points at ${f.name}. Remove it from this folder's env files.`);
}

// A Supabase JWT key carries its project ref; make sure both keys belong to the dev project.
function jwtRef(token) {
  try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).ref; } catch { return null; }
}
for (const name of ['NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']) {
  const ref = process.env[name] ? jwtRef(process.env[name]) : null;
  if (process.env[name] && ref && ref !== DEV_REF) problems.push(`${name} belongs to project "${ref}", not relaymanaged-dev.`);
}

const list = (v) => (v || '').split(',').map((s) => s.trim());
if (process.env.NEXT_PUBLIC_BRAND !== 'managed') problems.push('NEXT_PUBLIC_BRAND must be "managed" (white skin).');
if (!list(process.env.RELAY_FEATURES).includes('managed')) problems.push('RELAY_FEATURES must include "managed".');
if (!list(process.env.NEXT_PUBLIC_RELAY_FEATURES).includes('managed')) problems.push('NEXT_PUBLIC_RELAY_FEATURES must include "managed".');

// Nothing here may spend money or email real people.
const stripe = process.env.STRIPE_SECRET_KEY || '';
if (!stripe) problems.push("STRIPE_SECRET_KEY is missing, and the sign-in screen cannot load without a value. Add this line to .env.local: STRIPE_SECRET_KEY=sk_test_placeholder_not_a_real_key");
if (stripe.startsWith('sk_live') || stripe.startsWith('rk_live')) problems.push('A live Stripe key is loaded. Use none, or an sk_test_ key.');
const resend = process.env.RESEND_API_KEY || '';
if (resend.startsWith('re_') && !resend.startsWith('re_local')) problems.push('A real Resend key is loaded. Local testing must not send real email (leave it empty or re_local...).');
if (process.env.RELAY_AUTO_CONFIRM_SIGNUP) problems.push('RELAY_AUTO_CONFIRM_SIGNUP is set. Remove it.');

if (problems.length) {
  console.error('\nNot starting. RelayManaged local testing is locked to the relaymanaged-dev database:\n - ' + problems.join('\n - ') + '\n');
  process.exit(1);
}
console.log('RelayManaged local: database = relaymanaged-dev (separate from live Relay).');
console.log('Stripe:', stripe ? 'test key' : 'off', '| email:', resend ? 'test outbox' : 'off', '| AI:', process.env.ANTHROPIC_API_KEY ? 'ON (uses credit)' : 'off');
