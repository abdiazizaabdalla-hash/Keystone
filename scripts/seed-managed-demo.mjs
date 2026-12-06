// Fills the relaymanaged-dev database (and ONLY it) with realistic demo data for every test account: files, listings, checklists,
// documents, messages and Managed requests in every stage. Run AFTER `npm run seed:managed-dev`.
//   npm run seed:managed-demo              add the demo data (skips if already there)
//   npm run seed:managed-demo -- --reset   delete the demo data first, then add it again
// The start check refuses any other database, so this can never touch relaytc.com.
import nextEnv from '@next/env';
import { createClient } from '@supabase/supabase-js';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

const check = spawnSync(process.execPath, ['scripts/check-managed-dev-env.mjs'], { stdio: 'inherit' });
if (check.status !== 0) process.exit(1);
nextEnv.loadEnvConfig(process.cwd(), true);
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const warn = (what, err) => console.warn(`  ! ${what}: ${err?.message || err}`);
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const ago = (h) => new Date(Date.now() - h * 3600000).toISOString();
async function ins(table, row, what = table) {
  const { data, error } = await db.from(table).insert(row).select().maybeSingle();
  if (error) { warn(what, error); return null; }
  return data;
}

const { data: list, error: listErr } = await db.auth.admin.listUsers({ perPage: 1000 });
if (listErr) { console.error('Cannot reach relaymanaged-dev:', listErr.message); process.exit(1); }
const U = {};
for (const k of ['admin', 'broker', 'agent', 'agent2', 'tc1', 'tc2', 'tc3']) {
  const u = list.users.find((x) => x.email === `${k}@managed.local`);
  if (!u) { console.error(`Missing ${k}@managed.local. Run "npm run seed:managed-dev" first.`); process.exit(1); }
  U[k] = u;
}

if (process.argv.includes('--reset')) {
  console.log('Removing earlier demo data...');
  const { data: old } = await db.from('transactions').select('id').like('file_number', 'DEMO-%');
  const ids = (old || []).map((t) => t.id);
  if (ids.length) { await db.from('managed_requests').delete().in('transaction_id', ids); await db.from('transactions').delete().in('id', ids); }
  const { data: oldL } = await db.from('listings').select('id').like('mls_number', 'DEMO-%');
  const lids = (oldL || []).map((l) => l.id);
  if (lids.length) { await db.from('managed_requests').delete().in('listing_id', lids); await db.from('listings').delete().in('id', lids); }
  await db.from('managed_requests').delete().in('requested_by', [U.agent.id, U.agent2.id, U.broker.id]).is('transaction_id', null).is('listing_id', null);
  await db.from('direct_messages').delete().in('tc_user_id', [U.tc1.id, U.tc2.id]);
}
const { data: already } = await db.from('transactions').select('id').eq('file_number', 'DEMO-1001').maybeSingle();
if (already) { console.log('Demo data is already there. Use --reset to rebuild it.'); process.exit(0); }

async function agentRow(owner, name, email) {
  const { data: have } = await db.from('agents').select('id').eq('tc_user_id', owner.id).ilike('email', email).limit(1);
  if (have?.length) return have[0].id;
  const r = await ins('agents', { tc_user_id: owner.id, name, email, flat_fee: 400, commission_percent: 0 }, `agent profile ${email}`);
  return r?.id;
}
const avery = await agentRow(U.agent, 'Avery Agent', 'agent@managed.local');
const indy = await agentRow(U.agent2, 'Indy Agent', 'agent2@managed.local');
await agentRow(U.tc1, 'Avery Agent', 'agent@managed.local');
await agentRow(U.tc1, 'Indy Agent', 'agent2@managed.local');
await agentRow(U.tc2, 'Avery Agent', 'agent@managed.local');
await agentRow(U.tc2, 'Indy Agent', 'agent2@managed.local');

const CHECKLIST = [
  ['Earnest money received', -20], ['Option fee paid', -20], ['Title commitment ordered', -14], ['Survey ordered', -10],
  ['Option period ends', -6], ['Appraisal scheduled', -5], ['Loan approval / clear to close', -3], ['Final walkthrough', -1], ['Closing and funding', 0],
];
async function makeDeal({ n, owner, agentRowId, address, price, status, closeIn, tcUser, doneUpTo, docs, msgs }) {
  const tx = await ins('transactions', {
    agent_id: agentRowId, tc_user_id: owner.id, file_number: `DEMO-${n}`, property_address: address, purchase_price: price, status,
    checklist_template_name: 'Texas resale', acceptance_date: day(closeIn - 30), closing_date: day(closeIn), inbound_token: randomBytes(12).toString('hex'),
  }, `file ${n}`);
  if (!tx) return null;
  await db.from('tasks').insert(CHECKLIST.map(([name, off], i) => ({ transaction_id: tx.id, name, completed: i < doneUpTo, sort_order: i, due_date: day(closeIn + off) }))).then(({ error }) => error && warn(`checklist ${n}`, error));
  for (const [i, d] of (docs || []).entries()) {
    await ins('documents', { transaction_id: tx.id, category: d.cat, document_type: d.type, file_name: d.name, storage_path: `demo/${tx.id}/${d.name}`, content_type: 'application/pdf', file_size: 120000 + i * 8000, uploaded_by: d.by, requires_signature: Boolean(d.sig), is_signed: Boolean(d.signed) }, `document ${d.name}`);
  }
  for (const [i, m] of (msgs || []).entries()) {
    await ins('messages', { transaction_id: tx.id, sender_id: m.by, sender_role: m.role, body: m.body, created_at: ago(60 - i * 6) }, 'message');
  }
  if (tcUser) {
    await db.from('transaction_agents').upsert({ transaction_id: tx.id, agent_user_id: tcUser.id, invited_by: owner.id }, { onConflict: 'transaction_id,agent_user_id', ignoreDuplicates: true }).then(({ error }) => error && warn('coordinator access', error));
    await db.from('agent_invites').upsert({ transaction_id: tx.id, email: tcUser.email, invited_by: owner.id, status: 'accepted', accepted_at: new Date().toISOString() }, { onConflict: 'transaction_id,email' }).then(({ error }) => error && warn('coordinator invite', error));
  }
  return tx;
}
const contract = (by) => ({ cat: 'contract_disclosures', type: 'Purchase Contract', name: 'Executed purchase contract.pdf', by });
const disc = (by) => ({ cat: 'contract_disclosures', type: 'Seller Disclosure', name: 'Sellers disclosure notice.pdf', by });
const addendum = (by) => ({ cat: 'amendments_addenda', type: 'Other Addenda', name: 'Third party financing addendum.pdf', by, sig: true });
const title = (by) => ({ cat: 'other', type: 'General', name: 'Title commitment.pdf', by });

console.log('Creating demo files...');
const t1 = await makeDeal({ n: 1001, owner: U.agent, agentRowId: avery, address: '412 Maple Ridge Dr, Austin, TX 78704', price: 468000, status: 'Under Contract', closeIn: 21, tcUser: U.tc1, doneUpTo: 3,
  docs: [contract(U.agent.id), disc(U.agent.id), addendum(U.tc1.id), title(U.tc1.id)],
  msgs: [
    { by: U.agent.id, role: 'agent', body: 'Hi Tess, the Okafors are under contract on Maple Ridge. Option ends in 6 days. Anything you need from me?' },
    { by: U.tc1.id, role: 'tc', body: 'Got it, thanks Avery. Earnest money and option fee are both in. I ordered the title commitment this morning.' },
    { by: U.tc1.id, role: 'tc', body: 'Survey is the next open item. I will send you a signing request for the financing addendum today.' },
    { by: U.agent.id, role: 'agent', body: 'Perfect. Lauren Okafor asked about the walkthrough date, I told her we would confirm it after the appraisal.' },
  ] });
const t2 = await makeDeal({ n: 1002, owner: U.agent, agentRowId: avery, address: '88 Willow Creek Ln, Round Rock, TX 78664', price: 389500, status: 'Contract Pending', closeIn: 33, tcUser: U.tc2, doneUpTo: 1,
  docs: [contract(U.agent.id)],
  msgs: [
    { by: U.agent.id, role: 'agent', body: 'Welcome aboard, Theo. The Nguyens go under contract this week. Contract is uploaded.' },
    { by: U.tc2.id, role: 'tc', body: 'Thanks Avery. I will set up the checklist and send the welcome note to the buyers today.' },
  ] });
const t3 = await makeDeal({ n: 1003, owner: U.agent, agentRowId: avery, address: '2201 Bluebonnet Trl, Cedar Park, TX 78613', price: 524000, status: 'Closing', closeIn: 2, tcUser: U.tc1, doneUpTo: 8,
  docs: [contract(U.agent.id), disc(U.agent.id), title(U.tc1.id)],
  msgs: [
    { by: U.tc1.id, role: 'tc', body: 'Clear to close from the lender. Funding is scheduled for Friday. I will confirm once it records.' },
    { by: U.agent.id, role: 'agent', body: 'Great work. The Patels are thrilled. I will confirm the closing on my side when funds hit.' },
  ] });
const t4 = await makeDeal({ n: 1004, owner: U.agent2, agentRowId: indy, address: '17 Live Oak Ct, San Marcos, TX 78666', price: 331000, status: 'Under Contract', closeIn: 18, tcUser: U.tc2, doneUpTo: 4,
  docs: [contract(U.agent2.id), disc(U.agent2.id), addendum(U.tc2.id)],
  msgs: [
    { by: U.agent2.id, role: 'agent', body: 'Theo, the Murphys have an appraisal gap concern. Can you keep an eye on the appraisal date?' },
    { by: U.tc2.id, role: 'tc', body: 'On it. Appraisal is booked for Thursday. I will update the checklist as soon as the report comes in.' },
  ] });
await makeDeal({ n: 1005, owner: U.agent2, agentRowId: indy, address: '905 Cedar Hollow Rd, Kyle, TX 78640', price: 298000, status: 'Contract Pending', closeIn: 38, doneUpTo: 0, docs: [contract(U.agent2.id)], msgs: [] });

console.log('Creating a listing...');
const listing = await ins('listings', { tc_user_id: U.agent2.id, agent_id: indy, property_address: '34 Prairie Wind Dr, Buda, TX 78610', seller_name: 'Marcus Silva', seller_email: 'marcus.silva@example.com', list_price: 425000, planned_list_date: day(5), expiration_date: day(185), mls_number: 'DEMO-5510', status: 'preparing', notes: 'Seller wants photos and a sign up by Friday.' }, 'listing');
if (listing) {
  const steps = ['Listing agreement signed', 'Seller disclosure completed', 'Photos scheduled', 'MLS entry drafted', 'Sign and lockbox', 'Go live'];
  await db.from('listing_tasks').insert(steps.map((name, i) => ({ listing_id: listing.id, name, offset_days: i - 5, due_date: day(i), completed: i < 2 }))).then(({ error }) => error && warn('listing checklist', error));
  await db.from('listing_coordinators').upsert({ listing_id: listing.id, email: U.tc1.email, invited_by: U.agent2.id, coordinator_user_id: U.tc1.id, status: 'accepted', accepted_at: new Date().toISOString() }, { onConflict: 'listing_id,email' }).then(({ error }) => error && warn('listing coordinator', error));
}

console.log('Creating RelayManaged requests...');
const base = { fee_cents: 50000, payout_cents: 15000, retention_cents: 0 };
const bro = { payer_type: 'brokerage', payer_user_id: U.broker.id, brokerage_owner_id: U.broker.id };
const reqs = [
  { t: t1, requested_by: U.agent.id, ...bro, city: 'Austin', state: 'TX', deal_type: 'Resale', side: 'Buyer', key_date: day(21), status: 'in_progress', tc_user_id: U.tc1.id, assigned_at: ago(300), setup_approved_at: ago(290), setup_approved_by: U.agent.id },
  { t: t2, requested_by: U.agent.id, ...bro, city: 'Round Rock', state: 'TX', deal_type: 'Resale', side: 'Buyer', key_date: day(33), status: 'assigned', tc_user_id: U.tc2.id, assigned_at: ago(30) },
  { t: t3, requested_by: U.agent.id, ...bro, city: 'Cedar Park', state: 'TX', deal_type: 'Resale', side: 'Seller', key_date: day(2), status: 'awaiting_confirmation', tc_user_id: U.tc1.id, assigned_at: ago(700), setup_approved_at: ago(690), setup_approved_by: U.agent.id },
  { t: t4, requested_by: U.agent2.id, payer_type: 'agent', payer_user_id: U.agent2.id, city: 'San Marcos', state: 'TX', deal_type: 'Resale', side: 'Buyer', key_date: day(18), status: 'in_progress', tc_user_id: U.tc2.id, assigned_at: ago(200), setup_approved_at: ago(190), setup_approved_by: U.agent2.id },
  { l: listing, kind: 'listing', requested_by: U.agent2.id, payer_type: 'agent', payer_user_id: U.agent2.id, city: 'Buda', state: 'TX', deal_type: 'Resale', side: 'Seller', key_date: day(5), status: 'in_progress', tc_user_id: U.tc1.id, assigned_at: ago(100), setup_approved_at: ago(90), setup_approved_by: U.agent2.id },
  { requested_by: U.agent.id, ...bro, city: 'Georgetown', state: 'TX', deal_type: 'New build', side: 'Buyer', key_date: day(44), status: 'offered', offers: [U.tc1, U.tc2] },
];
for (const r of reqs) {
  const { t, l, offers, kind, ...rest } = r;
  const row = { kind: kind || 'transaction', ...rest, ...base, ...(t ? { transaction_id: t.id } : {}), ...(l ? { listing_id: l.id } : {}) };
  const made = await ins('managed_requests', row, `request ${rest.city}`);
  if (made && offers) await db.from('managed_offers').insert(offers.map((tc) => ({ request_id: made.id, tc_user_id: tc.id, payout_cents: base.payout_cents, expires_at: new Date(Date.now() + 6 * 3600000).toISOString() }))).then(({ error }) => error && warn('offers', error));
}
const closedReq = await ins('managed_requests', { kind: 'transaction', requested_by: U.agent2.id, payer_type: 'agent', payer_user_id: U.agent2.id, city: 'Kyle', state: 'TX', deal_type: 'Resale', side: 'Seller', key_date: day(-12), status: 'closed', tc_user_id: U.tc2.id, assigned_at: ago(1000), closed_at: ago(250), ...base }, 'closed request');
// its money: invoice paid, payout sent (the payments screens read these rows)
if (closedReq) {
  await db.from('managed_ledger').insert([
    { request_id: closedReq.id, kind: 'invoice', idempotency_key: `demo-invoice:${closedReq.id}`, amount_cents: base.fee_cents, status: 'settled', stripe_ref: 'in_demo', settled_at: ago(250), paid_at: ago(200) },
    { request_id: closedReq.id, kind: 'payout', idempotency_key: `demo-payout:${closedReq.id}`, amount_cents: base.payout_cents, status: 'settled', stripe_ref: 'tr_demo', settled_at: ago(250) },
  ]).then(({ error }) => error && warn('ledger', error));
}

for (const [tc, agent, lines] of [
  [U.tc1, U.agent, [['agent', 'Hi Tess, quick question about the survey on Maple Ridge.'], ['tc', 'Sure Avery. The surveyor can come Wednesday. Does that work for the sellers?'], ['agent', 'Yes, I will confirm with them tonight.']]],
  [U.tc2, U.agent2, [['agent', 'Theo, thanks for stepping in on San Marcos so quickly.'], ['tc', 'Happy to help. Send me anything new for the file and I will keep it moving.']]],
]) {
  for (const [i, [role, body]] of lines.entries()) {
    await ins('direct_messages', { tc_user_id: tc.id, agent_email: agent.email, sender_id: role === 'tc' ? tc.id : agent.id, sender_role: role, body, created_at: ago(40 - i * 4) }, 'direct message');
  }
}

// Careers and Contact form submissions (needs add-managed-leads.sql in the dev project)
{
  const { count } = await db.from('managed_leads').select('id', { count: 'exact', head: true });
  if (!count) await db.from('managed_leads').insert([
    { kind: 'coordinator', name: 'Priya Raman', email: 'priya@example.com', phone: '512-555-0148', data: { states: 'TX', years: '7', capacity: '6', types: 'Resale, new build', businessWebsite: 'https://priyatc.example.com', experience: 'Seven years coordinating for two Austin brokerages.' } },
    { kind: 'coordinator', name: 'Marcus Bell', email: 'marcus@example.com', data: { states: 'TX, OK', years: '4', capacity: '4', types: 'Resale, listings', experience: 'Independent TC, mostly overflow work.' }, status: 'contacted' },
    { kind: 'consultation', name: 'Dana Whitfield', email: 'dana@example.com', role: 'brokerage', data: { company: 'Whitfield Realty', agents: '48', message: 'Overflow files, about 10 a month.' } },
  ]).then(({ error }) => error && warn('leads (run add-managed-leads.sql in the dev project first)', error));
}

console.log('\nDone. Every account now has data:');
console.log('  agent@     3 files (all with Managed coordinators), documents, messages');
console.log('  agent2@    2 files, 1 listing, 1 file ready to hand off');
console.log('  broker@    pays for agent@ files (3 active Managed files)');
console.log('  tc1@/tc2@  files in progress, an open offer each, messages');
console.log('  tc3@       applicant (approve from admin@)');
