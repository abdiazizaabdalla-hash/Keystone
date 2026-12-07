// Read-only: tells you which RelayManaged SQL files have already been run on relaymanaged-dev, by asking the database whether
// the tables and columns each file creates exist. It changes nothing and never prints a key. Refuses to run on any other database.
import nextEnv from '@next/env';
nextEnv.loadEnvConfig(process.cwd(), true);
const DEV_URL = 'https://aivkspujmygjmssnrydm.supabase.co';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (url !== DEV_URL || !key) { console.error(`Stopped: this check only runs against relaymanaged-dev (${DEV_URL}). NEXT_PUBLIC_SUPABASE_URL is "${url ?? 'not set'}".`); process.exit(1); }

const CHECKS = [
  ['add-managed-service.sql', [['managed_coordinators', 'user_id,status,available,monthly_capacity'], ['managed_pricing', '*'], ['managed_requests', 'id,status,tc_user_id,payer_user_id,fee_cents,payout_cents,retention_cents'], ['managed_offers', '*'], ['managed_confirmations', '*'], ['managed_ledger', 'request_id,kind,status,amount_cents,paid_at'], ['managed_audit', '*']]],
  ['add-managed-profile.sql', [['managed_coordinators', 'photo_url'], ['managed_coordinators', 'bio'], ['managed_coordinators', 'website'], ['managed_coordinators', 'business_name']]],
  ['add-managed-leads.sql', [['managed_leads', '*']]],
  ['add-managed-upfront.sql', [['managed_requests', 'payment_option,upfront_cents']]],
];
async function has(table, cols) {
  const r = await fetch(`${url}/rest/v1/${table}?select=${cols}&limit=0`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (r.ok) return { ok: true };
  const e = await r.json().catch(() => ({}));
  return { ok: false, why: e.message || String(r.status) };
}
let todo = 0;
for (const [file, parts] of CHECKS) {
  const missing = [];
  for (const [t, c] of parts) { const x = await has(t, c); if (!x.ok) missing.push(`${t}(${c}): ${x.why}`); }
  if (missing.length) { todo++; console.log(`RUN  ${file}\n       ${missing.join('\n       ')}`); } else console.log(`done ${file}`);
}
console.log(todo ? `\n${todo} file(s) still to run on relaymanaged-dev.` : '\nAll RelayManaged SQL files are already in relaymanaged-dev.');
