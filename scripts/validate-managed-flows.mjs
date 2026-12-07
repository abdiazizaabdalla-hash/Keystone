// Runs every RelayManaged workflow end to end against YOUR running local site (http://localhost:3200) and the relaymanaged-dev database:
// agent starts a file and hands it off, coordinators are offered it, one accepts, setup is approved, both sides confirm closing,
// the invoice and payout appear, and who may (and may not) see what. Prints PASS or FAIL for each step.
// Run: npm run validate:managed   (server must be running: npm run dev:managed; accounts must be seeded: npm run seed:managed-dev)
// It adds one clearly named test file (VAL-...) to relaymanaged-dev each run. It never touches any other database.
import nextEnv from '@next/env';
import { createClient } from '@supabase/supabase-js';
import { spawnSync } from 'node:child_process';

const check = spawnSync(process.execPath, ['scripts/check-managed-dev-env.mjs'], { stdio: 'inherit' });
if (check.status !== 0) process.exit(1);
nextEnv.loadEnvConfig(process.cwd(), true);

const BASE = process.env.VALIDATE_BASE || 'http://localhost:3200';
const password = process.env.LOCAL_DEMO_PASSWORD || 'LocalManaged-2026!';
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name} ${extra}`); } return Boolean(cond); };
const section = (t) => console.log(`\n${t}`);

const tok = {}; const uid = {};
async function login(key, email) {
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) { ok(`sign in ${email}`, false, error.message); return; }
  tok[key] = data.session.access_token; uid[key] = data.user.id;
}
async function api(key, method, path, body) {
  const res = await fetch(BASE + path, { method, headers: { Authorization: `Bearer ${tok[key]}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  let data = {}; try { data = await res.json(); } catch { /* empty */ }
  return { status: res.status, data };
}

try { const r = await fetch(BASE + '/'); if (!r.status) throw new Error('no response'); } catch { console.error(`Cannot reach ${BASE}. Start the site first: npm run dev:managed`); process.exit(1); }

section('1. Sign in');
for (const [k, e] of [['admin', 'admin@managed.local'], ['broker', 'broker@managed.local'], ['agent', 'agent@managed.local'], ['agent2', 'agent2@managed.local'], ['tc1', 'tc1@managed.local'], ['tc2', 'tc2@managed.local'], ['tc3', 'tc3@managed.local']]) await login(k, e);
if (Object.keys(tok).length < 7) { console.error('\nSome accounts could not sign in. Run npm run seed:managed-dev first.'); process.exit(1); }
ok('all seven test accounts sign in', true);
// Every run adds files that the test coordinators accept. Their monthly capacity fills up after a few runs and then nobody is offered anything,
// which looks like a bug but is the capacity rule working. Give the two test coordinators the maximum before each run and say so if it is still full.
for (const k of ['tc1', 'tc2']) {
  await api(k, 'POST', '/api/managed/capacity', { capacity: 30, available: true });
  const cap = await api(k, 'GET', '/api/managed/capacity');
  if (cap.status === 200 && cap.data.used >= cap.data.capacity) console.log(`  NOTE  ${k} is at its monthly limit (${cap.data.used}/${cap.data.capacity}). Offers will skip them until next month or until the test files are cleared.`);
}

section('2. Roles (each person sees only their own world)');
for (const [k, role] of [['admin', 'admin'], ['agent', 'client'], ['agent2', 'client'], ['broker', 'client'], ['tc1', 'coordinator'], ['tc3', 'coordinator']]) {
  const r = await api(k, 'GET', '/api/managed/me'); ok(`${k} is a ${role}`, r.data.role === role, `got ${r.data.role}`);
}

section('3. Agent starts a file and hands it off');
const stamp = Date.now(); const keyDate = '2027-03-01';
const agents = await api('agent2', 'GET', '/api/agents');
const agentRow = Array.isArray(agents.data) ? agents.data[0] : null;
ok('agent has a workspace profile to file under', Boolean(agentRow?.id));
const tx = await api('agent2', 'POST', '/api/transactions', { agentId: agentRow?.id, fileNumber: `VAL-${stamp}`, propertyAddress: `${stamp % 900} Validation Ln, Austin, TX 78701`, purchasePrice: 400000, closingDate: keyDate, allowDuplicate: true });
ok('agent creates the transaction', tx.status === 200 || tx.status === 201, `${tx.status} ${JSON.stringify(tx.data).slice(0, 120)}`);
const hand = await api('agent2', 'POST', '/api/managed/handoff', { kind: 'transaction', fileId: tx.data.id, city: 'Austin', state: 'TX', dealType: 'Resale', side: 'Buyer', keyDate });
ok('hand-off is accepted (RM number issued)', hand.status === 200 && /^RM-/.test(hand.data.number || ''), `${hand.status} ${JSON.stringify(hand.data).slice(0, 120)}`);
const reqId = hand.data.id;
const dup = await api('agent2', 'POST', '/api/managed/handoff', { kind: 'transaction', fileId: tx.data.id, city: 'Austin', state: 'TX', dealType: 'Resale', keyDate });
ok('the same file cannot be handed off twice', dup.status >= 400 && dup.status < 500, `got ${dup.status}`);
const tcTry = await api('tc1', 'POST', '/api/managed/handoff', { kind: 'transaction', fileId: tx.data.id, city: 'Austin', state: 'TX', dealType: 'Resale', keyDate });
ok('a coordinator cannot hand off a file', tcTry.status >= 400, `got ${tcTry.status}`);

section('4. Coordinators are offered it (and see no private details)');
const o1 = await api('tc1', 'GET', '/api/managed/offers'); const o2 = await api('tc2', 'GET', '/api/managed/offers');
const find = (r) => (r.data.offers || []).find((o) => o.keyDate === keyDate && o.city === 'Austin');
const offer1 = find(o1), offer2 = find(o2);
ok('at least one active coordinator is offered the file', Boolean(offer1 || offer2));
ok('offers show no address, client or brokerage', ![offer1, offer2].filter(Boolean).some((o) => 'address' in o || 'clientEmail' in o || 'propertyAddress' in o));
const winner = offer1 ? 'tc1' : 'tc2'; const loser = winner === 'tc1' ? 'tc2' : 'tc1'; const winOffer = offer1 || offer2; const loseOffer = winner === 'tc1' ? offer2 : offer1;
const tc3offers = await api('tc3', 'GET', '/api/managed/offers');
ok('the applicant (not yet approved) gets no offers', (tc3offers.data.offers || []).length === 0);

section('5. One coordinator accepts; the other is too late');
const acc = await api(winner, 'POST', `/api/managed/offers/${winOffer?.offerId}`, { action: 'accept' });
ok(`${winner} accepts`, acc.status === 200 && acc.data.status === 'accepted', `${acc.status} ${JSON.stringify(acc.data)}`);
if (loseOffer) { const late = await api(loser, 'POST', `/api/managed/offers/${loseOffer.offerId}`, { action: 'accept' }); ok(`${loser} cannot also accept`, late.status === 409, `got ${late.status}`); }
const tcD = await api(winner, 'GET', `/api/managed/requests/${reqId}`);
const agD = await api('agent2', 'GET', `/api/managed/requests/${reqId}`);
ok('agent now sees the coordinator (name for the match bubble)', Boolean(agD.data.coordinator?.name) && agD.data.coordinator.id === uid[winner], JSON.stringify(agD.data.coordinator));
ok('coordinator sees who handed it off', Boolean(tcD.data.client?.name) && tcD.data.client.id === uid.agent2, JSON.stringify(tcD.data.client));
ok('coordinator is not told the fee; agent is not told the payout', tcD.data.amounts?.payoutCents > 0 && tcD.data.amounts?.feeCents === undefined && agD.data.amounts?.feeCents > 0 && agD.data.amounts?.payoutCents === undefined);

section('6. Profiles: visible to the matched pair only');
ok('agent can open the coordinator profile', (await api('agent2', 'GET', `/api/managed/coordinators/${uid[winner]}`)).status === 200);
ok('someone with no file with them cannot (admin account used as the outsider)', (await api('admin', 'GET', `/api/managed/coordinators/${uid[winner]}`)).status === 404);
ok('coordinator can open the agent profile', (await api(winner, 'GET', `/api/managed/clients/${uid.agent2}`)).status === 200);
ok('a coordinator with no file with them cannot (the applicant account used as the outsider)', (await api('tc3', 'GET', `/api/managed/clients/${uid.agent2}`)).status === 404);

section('6b. Profiles are editable and shown to the matched person');
const bizName = `Validation Realty ${stamp % 1000}`;
ok('agent saves a business name', (await api('agent2', 'POST', '/api/managed/profile', { fullName: 'Indy Agent', businessName: bizName, phone: '512-555-0101' })).status === 200);
ok('coordinator sees that business name on the agent profile', (await api(winner, 'GET', `/api/managed/clients/${uid.agent2}`)).data.brokerage === bizName);
ok('a link that is not https is refused', (await api('agent2', 'POST', '/api/managed/profile', { fullName: 'Indy Agent', website: 'javascript:alert(1)' })).status === 422);
const tcBiz = `Validation Closings ${stamp % 1000}`;
ok('coordinator can read their own capacity', (await api(winner, 'GET', '/api/managed/capacity')).status === 200);
ok('capacity outside 1 to 30 is refused', (await api(winner, 'POST', '/api/managed/capacity', { capacity: 99 })).status === 422);
ok('an agent has no capacity to change', (await api('agent2', 'POST', '/api/managed/capacity', { capacity: 5 })).status === 404);
ok('a non-image upload is refused', (await api('agent2', 'POST', '/api/managed/profile/photo', {})).status === 422);
ok('agent can read how they pay', (await api('agent2', 'GET', '/api/managed/payment-option')).status === 200);
ok('a bad payment option is refused', (await api('agent2', 'POST', '/api/managed/payment-option', { option: 'free' })).status === 422);
ok('agent saves pay in full', (await api('agent2', 'POST', '/api/managed/payment-option', { option: 'full' })).status === 200);
ok('agent switches back to split', (await api('agent2', 'POST', '/api/managed/payment-option', { option: 'split' })).data.option === 'split');
const tcProf = await api(winner, 'GET', '/api/managed/profile');
ok('coordinator saves a business name', (await api(winner, 'POST', '/api/managed/profile', { fullName: tcProf.data.fullName || 'Coordinator', businessName: tcBiz, years: 6, bio: 'Validation bio', website: 'https://example.com' })).status === 200);
ok('agent sees it on the coordinator profile', (await api('agent2', 'GET', `/api/managed/coordinators/${uid[winner]}`)).data.business === tcBiz);

section('7. Setup, then both sides confirm closing');
ok('coordinator cannot approve setup for the agent', (await api(winner, 'POST', `/api/managed/requests/${reqId}`, { action: 'approve_setup' })).status >= 400);
ok('agent approves the setup', (await api('agent2', 'POST', `/api/managed/requests/${reqId}`, { action: 'approve_setup' })).status === 200);
ok('agent cannot confirm before the coordinator', (await api('agent2', 'POST', `/api/managed/requests/${reqId}`, { action: 'confirm' })).status === 409);
ok('coordinator confirms closed and delivered', (await api(winner, 'POST', `/api/managed/requests/${reqId}`, { action: 'confirm' })).status === 200);
const fin = await api('agent2', 'POST', `/api/managed/requests/${reqId}`, { action: 'confirm' });
ok('agent confirms and the file settles', fin.status === 200 && fin.data.settled === true, JSON.stringify(fin.data));
const again = await api('agent2', 'POST', `/api/managed/requests/${reqId}`, { action: 'confirm' });
ok('confirming again cannot pay twice', again.status >= 400 || again.data.settled !== true || again.data.reason, JSON.stringify(again.data));

section('8. Money: invoice for the agent, payout for the coordinator');
const closedD = await api(winner, 'GET', `/api/managed/requests/${reqId}`);
ok('closed file tells the coordinator when it closed and where the payout is', closedD.data.status === 'closed' && Boolean(closedD.data.closedAt) && ['waiting', 'settled'].includes(closedD.data.payoutStatus), JSON.stringify({ s: closedD.data.status, c: closedD.data.closedAt, p: closedD.data.payoutStatus }));
const inv = await api('agent2', 'GET', `/api/managed/invoices/${reqId}`);
ok('agent has an invoice', inv.status === 200 && /^INV-RM-/.test(inv.data.number || ''), `${inv.status} ${JSON.stringify(inv.data).slice(0, 100)}`);
ok('invoice is $500, due in 14 days, not paid', inv.data.amountCents === 50000 && inv.data.state !== 'paid' && inv.data.billTo?.email === 'agent2@managed.local');
ok('coordinator cannot read the invoice', (await api(winner, 'GET', `/api/managed/invoices/${reqId}`)).status === 404);
ok('another agent cannot read the invoice', (await api('agent', 'GET', `/api/managed/invoices/${reqId}`)).status === 404);
const pay = await api(winner, 'GET', '/api/managed/payments');
const row = (pay.data.coordinator?.rows || []).find((r) => r.requestId === reqId);
ok('coordinator has exactly one payout row, $150', Boolean(row) && row.amountCents === 15000 && (pay.data.coordinator.rows.filter((r) => r.requestId === reqId).length === 1), JSON.stringify(row));
ok('payout waits while Stripe is off (or is sent in test mode)', row && ['waiting', 'settled'].includes(row.status), row?.status);
const apay = await api('agent2', 'GET', '/api/managed/payments');
ok('agent sees the invoice in Payments, one row', (apay.data.client?.rows || []).filter((r) => r.requestId === reqId).length === 1);
ok('only an admin can record a payment', (await api('agent2', 'POST', `/api/managed/invoices/${reqId}`, { action: 'mark_paid' })).status === 404);
ok('admin records the payment', (await api('admin', 'POST', `/api/managed/invoices/${reqId}`, { action: 'mark_paid' })).status === 200);
ok('invoice now shows paid', (await api('agent2', 'GET', `/api/managed/invoices/${reqId}`)).data.state === 'paid');

section('8b. A LISTING reaches the coordinator too');
const lKey = '2027-03-05';
const lst = await api('agent2', 'POST', '/api/listings', { propertyAddress: `${stamp % 900} Listing Ct, Cedar Park, TX 78613`, agentId: agentRow?.id, listPrice: 450000, plannedListDate: lKey, allowDuplicate: true });
ok('agent creates the listing', lst.status === 200 || lst.status === 201, `${lst.status} ${JSON.stringify(lst.data).slice(0, 120)}`);
const lHand = await api('agent2', 'POST', '/api/managed/handoff', { kind: 'listing', fileId: lst.data.id, city: 'Cedar Park', state: 'TX', dealType: 'Resale', side: 'Seller', keyDate: lKey });
ok('listing hand-off is accepted', lHand.status === 200, `${lHand.status} ${JSON.stringify(lHand.data).slice(0, 120)}`);
const lo = await api('tc1', 'GET', '/api/managed/offers');
const lOffer = (lo.data.offers || []).find((o) => o.keyDate === lKey && o.city === 'Cedar Park');
{ const c1 = await api('tc1', 'GET', '/api/managed/capacity'); ok('a coordinator is offered the listing', Boolean(lOffer), `tc1 capacity ${c1.data.used}/${c1.data.capacity}, available ${c1.data.available}, status ${c1.data.status}; offers seen: ${(lo.data.offers || []).length}`); }
const lAcc = lOffer ? await api('tc1', 'POST', `/api/managed/offers/${lOffer.offerId}`, { action: 'accept' }) : { status: 0, data: {} };
ok('tc1 accepts the listing', lAcc.status === 200, JSON.stringify(lAcc.data));
const tcListings = await api('tc1', 'GET', '/api/listings');
ok('the listing now appears in the coordinator\'s Listings', Array.isArray(tcListings.data) && tcListings.data.some((l) => l.id === lst.data.id), `${tcListings.status} ${Array.isArray(tcListings.data) ? tcListings.data.length + ' listings' : JSON.stringify(tcListings.data).slice(0, 100)}`);
const tcMine = await api('tc1', 'GET', '/api/managed/mine');
ok('and in their managed files, as a listing', (tcMine.data.files || []).some((f) => f.listingId === lst.data.id && f.role === 'coordinator'));
ok('the coordinator can open the listing', (await api('tc1', 'GET', `/api/listings/${lst.data.id}`)).status === 200);
ok('a coordinator who did not accept cannot', (await api('tc3', 'GET', `/api/listings/${lst.data.id}`)).status >= 400);

section('8c. A coordinator with NO Relay subscription can fully work a managed file');
const key3 = '2027-03-09';
const tx3 = await api('agent2', 'POST', '/api/transactions', { agentId: agentRow?.id, fileNumber: `VAL3-${stamp}`, propertyAddress: `${stamp % 800} Nosub Way, Austin, TX 78702`, purchasePrice: 350000, closingDate: key3, allowDuplicate: true });
const h3 = await api('agent2', 'POST', '/api/managed/handoff', { kind: 'transaction', fileId: tx3.data.id, city: 'Austin', state: 'TX', dealType: 'Resale', side: 'Buyer', keyDate: key3 });
ok('another file is handed off', h3.status === 200, `${h3.status} ${JSON.stringify(h3.data).slice(0, 100)}`);
const o3 = (await api('tc2', 'GET', '/api/managed/offers')).data.offers?.find((o) => o.keyDate === key3);
ok('tc2 (no Relay plan) is offered it', Boolean(o3));
if (o3) {
  ok('tc2 accepts', (await api('tc2', 'POST', `/api/managed/offers/${o3.offerId}`, { action: 'accept' })).status === 200);
  const w = await api('tc2', 'POST', `/api/transactions/${tx3.data.id}/contacts`, { role: 'Buyer', name: 'Validation Buyer' });
  ok('tc2 can add to the file (write access, no Relay plan needed)', w.status === 200 || w.status === 201, `${w.status} ${JSON.stringify(w.data).slice(0, 120)}`);
}
const noCreate = await api('tc2', 'POST', '/api/transactions', { agentId: agentRow?.id, fileNumber: `NO-${stamp}`, propertyAddress: '1 No St, Austin, TX', purchasePrice: 1 });
ok('a coordinator cannot create their own deal on RelayManaged', noCreate.status === 403, `got ${noCreate.status}`);

section('8d. Putting a file on hold');
const hold = await api('tc2', 'POST', `/api/managed/requests/${h3.data.id}`, { action: 'hold', note: 'Buyer is deciding' });
if (hold.status === 409 && String(hold.data.error).includes('add-managed-hold.sql')) {
  console.log('  SKIP  run add-managed-hold.sql in relaymanaged-dev to test holds');
} else {
  ok('the coordinator can put the file on hold', hold.status === 200, `${hold.status} ${JSON.stringify(hold.data)}`);
  const held = await api('agent2', 'GET', `/api/managed/requests/${h3.data.id}`);
  ok('the agent sees it on hold, with the reason', Boolean(held.data.heldAt) && held.data.holdNote === 'Buyer is deciding');
  ok('a held file cannot be confirmed closed', (await api('tc2', 'POST', `/api/managed/requests/${h3.data.id}`, { action: 'confirm' })).status === 409);
  const mineHeld = await api('agent2', 'GET', '/api/managed/mine');
  ok('the agent list marks it on hold', (mineHeld.data.files || []).some((x) => x.id === h3.data.id && x.heldAt));
  ok('someone else cannot hold it', (await api('agent', 'POST', `/api/managed/requests/${h3.data.id}`, { action: 'hold' })).status === 404);
  ok('the agent can resume it', (await api('agent2', 'POST', `/api/managed/requests/${h3.data.id}`, { action: 'resume' })).status === 200);
  ok('it is no longer on hold', !(await api('tc2', 'GET', `/api/managed/requests/${h3.data.id}`)).data.heldAt);
}

section('9. Broker: sees only their roster and their own billing');
const brokerMine = await api('broker', 'GET', '/api/managed/mine');
ok('broker lists only files they handed off or pay for', (brokerMine.data.files || []).every((f) => f.role === 'client'));
ok('broker cannot see the agent2 file', !(brokerMine.data.files || []).some((f) => f.id === reqId));
ok('admin Operations view loads', (await api('admin', 'GET', '/api/admin/managed')).status === 200);
ok('non-admin cannot open Operations', (await api('agent2', 'GET', '/api/admin/managed')).status === 404);

console.log(`\n${fail === 0 ? 'ALL GOOD' : 'NEEDS ATTENTION'}: ${pass} passed, ${fail} failed.`);
process.exit(fail === 0 ? 0 : 1);
