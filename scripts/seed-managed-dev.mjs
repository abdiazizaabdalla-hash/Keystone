// Creates test accounts in the relaymanaged-dev database (and ONLY there) and writes the logins to
// .local-accounts.txt (git-ignored). Safe to re-run: existing accounts are reused and reset to these settings.
// Run `npm run seed:managed-dev`; the start check refuses any other database.
import nextEnv from '@next/env';
import { createClient } from '@supabase/supabase-js';
import { writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const check = spawnSync(process.execPath, ['scripts/check-managed-dev-env.mjs'], { stdio: 'inherit' });
if (check.status !== 0) process.exit(1);
nextEnv.loadEnvConfig(process.cwd(), true);

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const password = process.env.LOCAL_DEMO_PASSWORD || 'LocalManaged-2026!';

const ALL_STATES = ['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'];
const ACCOUNTS = [
  { key: 'admin', label: 'Platform admin (Managed admin tab)', email: 'admin@managed.local', name: 'Ada Admin', app: { is_admin: true, plan: 'team' } },
  { key: 'broker', label: 'Brokerage owner / broker (pays for hand-offs)', email: 'broker@managed.local', name: 'Bea Broker', app: { plan: 'team' } },
  { key: 'agent', label: 'Agent with a workspace (broker roster)', email: 'agent@managed.local', name: 'Avery Agent', app: { role: 'agent', account_type: 'agent', agent_workspace: true, plan: 'pro' } },
  { key: 'agent2', label: 'Independent agent (pays for own hand-offs)', email: 'agent2@managed.local', name: 'Indy Agent', app: { role: 'agent', account_type: 'agent', agent_workspace: true, plan: 'pro' } },
  { key: 'tc1', label: 'Managed coordinator, ACTIVE, Relay Pro subscriber (can also create own deals)', email: 'tc1@managed.local', name: 'Tess Coordinator', app: { plan: 'pro' }, tc: { status: 'active', available: true, states: ALL_STATES, deal_types: [], monthly_capacity: 30, years_experience: 6, business_name: 'Tess Transactions LLC' } },
  { key: 'tc2', label: 'Managed coordinator, ACTIVE, NO Relay subscription (cannot create own deals)', email: 'tc2@managed.local', name: 'Theo Coordinator', app: {}, tc: { status: 'active', available: true, states: ALL_STATES, deal_types: [], monthly_capacity: 30, years_experience: 3, business_name: 'Theo Closings' } },
  { key: 'tc3', label: 'Coordinator who APPLIED (waiting for admin approval)', email: 'tc3@managed.local', name: 'Tina Applicant', app: { plan: 'pro' }, tc: { status: 'applied', available: false, states: ['TX'], deal_types: ['Resale'], monthly_capacity: 3, years_experience: 2, business_name: 'Tina TC' } },
];

const { data: list, error: listErr } = await admin.auth.admin.listUsers({ perPage: 1000 });
if (listErr) { console.error('Cannot reach relaymanaged-dev:', listErr.message); process.exit(1); }

const ids = {};
const lines = ['# RelayManaged local test logins (relaymanaged-dev database only). Not for production.', `# Password for every account: ${password}`, ''];
for (const a of ACCOUNTS) {
  const found = list.users.find((u) => u.email === a.email);
  if (found) {
    await admin.auth.admin.updateUserById(found.id, { password, email_confirm: true, app_metadata: { ...found.app_metadata, ...a.app }, user_metadata: { ...found.user_metadata, full_name: a.name, avatar_url: `/avatars/${a.key}.svg` } });
    ids[a.key] = found.id;
  } else {
    const { data, error } = await admin.auth.admin.createUser({ email: a.email, password, email_confirm: true, app_metadata: a.app, user_metadata: { full_name: a.name, avatar_url: `/avatars/${a.key}.svg` } });
    if (error) throw error;
    ids[a.key] = data.user.id;
  }
  lines.push(`${a.email}  # ${a.label}`);
}

for (const a of ACCOUNTS.filter((x) => x.tc)) {
  const now = new Date().toISOString();
  const row = { user_id: ids[a.key], ...a.tc, photo_url: `/avatars/${a.key}.svg`, activated_at: a.tc.status === 'active' ? now : null };
  const { error } = await admin.from('managed_coordinators').upsert(row, { onConflict: 'user_id' });
  if (error) console.warn(`Could not set up coordinator ${a.email}:`, error.message);
}

// The agent joins the broker's roster so the broker can hand off the agent's files (local shortcut; in the app the agent accepts an invitation).
const { data: open } = await admin.from('brokerage_links').select('id').eq('agent_user_id', ids.agent).eq('status', 'active').maybeSingle();
if (!open) {
  const { error } = await admin.from('brokerage_links').insert({ owner_user_id: ids.broker, agent_user_id: ids.agent, invited_email: 'agent@managed.local', status: 'active', responded_at: new Date().toISOString() });
  if (error) console.warn('Could not link the agent to the broker:', error.message);
}

writeFileSync('.local-accounts.txt', lines.join('\n') + '\n');
console.log(`\nDone. ${ACCOUNTS.length} accounts in relaymanaged-dev. Logins are in .local-accounts.txt (git-ignored).`);
