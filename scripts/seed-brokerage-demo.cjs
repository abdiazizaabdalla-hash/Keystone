// Fills ONE brokerage test account (relaytesting4@proton.me) with believable data so it looks like an operating brokerage:
// 5 agents on the roster (demo logins that cannot sign in: example.com address, no password), ~22 deals across every stage with
// checklists, closed deals with commission statements, required steps, document lists, file requirements and reviews,
// workflows, shared email and letter templates, a custom checklist, and broker <-> agent messages.
// Writes only rows belonging to that account and the demo agents it creates. Nothing is emailed.
//
//   node scripts/seed-brokerage-demo.cjs --dry      # shows what it would do
//   node scripts/seed-brokerage-demo.cjs            # does it (refuses if already seeded)
//   node scripts/seed-brokerage-demo.cjs --reset    # removes what it made, then re-adds it
const fs = require('fs');
const path = require('path');
const { createClient } = require(path.join(process.cwd(), 'node_modules/@supabase/supabase-js'));

const DRY = process.argv.includes('--dry');
const RESET = process.argv.includes('--reset');
const OWNER_EMAIL = 'relaytesting4@proton.me';
const MARK = 'demo-brokerage'; // in every demo agent's email and every demo template's description

const env = {};
for (const l of fs.readFileSync(path.join(process.cwd(), '.env.local'), 'utf8').split('\n')) {
  const t = l.trim();
  if (!t || t[0] === '#') continue;
  const e = t.indexOf('=');
  if (e < 0) continue;
  env[t.slice(0, e).trim()] = t.slice(e + 1).trim().replace(/^["']|["']$/g, '');
}
const s = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

const iso = (d) => d.toISOString().slice(0, 10);
const today = new Date();
const plus = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return d; };
const STEPS = ['Contract & File Setup', 'Earnest Money & Option', 'Inspection & Repairs', 'Title, Appraisal & Financing', 'Clear to Close', 'Closing & Post-Closing'];
const STAGES = ['Contract Pending', 'Contract & File Setup', 'Earnest Money & Option', 'Inspection & Repairs', 'Title, Appraisal & Financing', 'Clear to Close', 'Closed'];
const AGENTS = [
  { key: 'maya', name: 'Maya Chen', phone: '512-555-0141', split: ['percent', 80] },
  { key: 'jordan', name: 'Jordan Reyes', phone: '512-555-0142', split: ['percent', 75] },
  { key: 'priya', name: 'Priya Nair', phone: '512-555-0143', split: ['percent', 70] },
  { key: 'derek', name: 'Derek Walsh', phone: '512-555-0144', split: ['flat_brokerage', 450] },
  { key: 'sofia', name: 'Sofia Alvarez', phone: '512-555-0145', split: ['percent', 80] },
];
const STREETS = ['Juniper Hollow Dr', 'Barton Creek Blvd', 'Lamar Oaks Ln', 'Cedar Ridge Ct', 'Mueller Park Way', 'Zilker Terrace', 'Bee Cave Rd', 'Pecan Grove St', 'Rainey Row', 'Westlake Bend', 'Hyde Park Ave', 'Shoal Creek Dr'];
const CLIENTS = [['Priya Patel', 'Daniel Nguyen'], ['Maria Alvarez', 'Chris Thompson'], ['Aisha Rahman', 'Tom Becker'], ['Lauren Okafor', 'Victor Murphy'], ['Grace Silva', 'Omar Khan'], ['Elena Rossi', 'Ben Hart']];

const log = (...a) => console.log(...a);
async function must(p, what) { const r = await p; if (r.error) { throw new Error(`${what}: ${r.error.message || r.error.code}`); } return r.data; }

async function findUser(email) {
  for (let page = 1; page < 20; page++) {
    const { data } = await s.auth.admin.listUsers({ page, perPage: 1000 });
    const hit = data.users.find((u) => (u.email || '').toLowerCase() === email.toLowerCase());
    if (hit) return hit;
    if (data.users.length < 1000) return null;
  }
  return null;
}

async function removeDemo(ownerId) {
  const demoUsers = [];
  for (let page = 1; page < 20; page++) {
    const { data } = await s.auth.admin.listUsers({ page, perPage: 1000 });
    demoUsers.push(...data.users.filter((u) => (u.email || '').includes(MARK) && (u.email || '').endsWith('@example.com')));
    if (data.users.length < 1000) break;
  }
  const ids = demoUsers.map((u) => u.id);
  if (ids.length) {
    const tx = await s.from('transactions').select('id').in('tc_user_id', ids);
    const txIds = (tx.data || []).map((t) => t.id);
    if (txIds.length) {
      await s.from('deal_commissions').delete().in('transaction_id', txIds);
      await s.from('brokerage_file_reviews').delete().in('transaction_id', txIds);
      await s.from('tasks').delete().in('transaction_id', txIds);
      await s.from('transactions').delete().in('id', txIds);
    }
    await s.from('agents').delete().in('tc_user_id', ids);
    await s.from('brokerage_links').delete().in('agent_user_id', ids);
  }
  for (const t of ['brokerage_messages', 'brokerage_links', 'brokerage_required_steps', 'brokerage_document_lists', 'brokerage_workflows', 'brokerage_file_requirements']) await s.from(t).delete().eq('owner_user_id', ownerId);
  await s.from('doc_templates').delete().eq('owner_user_id', ownerId).like('description', `%${MARK}%`);
  await s.from('checklist_templates').delete().eq('tc_user_id', ownerId).like('name', '%(demo)%');
  for (const u of demoUsers) await s.auth.admin.deleteUser(u.id);
  log(`removed ${demoUsers.length} demo agents and their data`);
}

(async () => {
  const owner = await findUser(OWNER_EMAIL);
  if (!owner) throw new Error(`${OWNER_EMAIL} does not exist`);
  const ownerId = owner.id;
  const links = await s.from('brokerage_links').select('id').eq('owner_user_id', ownerId).limit(1);
  if (links.data && links.data.length && !RESET) { log('Already seeded. Use --reset to rebuild.'); return; }
  if (DRY) { log(`DRY: would seed ${OWNER_EMAIL} (${ownerId}) with ${AGENTS.length} agents and about 22 deals.${RESET ? ' --reset would remove the earlier demo data first.' : ''}`); return; }
  if (RESET) await removeDemo(ownerId);

  // ----- agents: demo logins on the roster -----
  const agentUsers = [];
  for (const a of AGENTS) {
    const email = `${a.key}.${MARK}@example.com`;
    const { data, error } = await s.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: a.name, onboarding_completed: true, phone: a.phone }, app_metadata: { role: 'agent', agent_workspace: true, plan: 'starter' } });
    if (error) throw new Error(`create ${email}: ${error.message}`);
    agentUsers.push({ ...a, id: data.user.id, email });
    await must(s.from('brokerage_links').insert({ owner_user_id: ownerId, agent_user_id: data.user.id, invited_email: email, status: 'active', invited_at: plus(-60).toISOString(), responded_at: plus(-59).toISOString(), default_split_type: a.split[0], default_split_value: a.split[1] }), 'link');
    await must(s.from('agents').insert({ tc_user_id: data.user.id, name: a.name, email, phone: a.phone, brokerage: 'Riverstone Realty Group', flat_fee: 0, commission_percent: 0 }), 'agent row');
  }
  log(`agents: ${agentUsers.length}`);

  // ----- brokerage setup -----
  await must(s.from('brokerage_required_steps').insert([
    ['transaction', 'Executed contract uploaded', 1], ['transaction', 'Earnest money receipt', 5], ['transaction', 'Agency disclosure signed', 3], ['transaction', 'Final walkthrough and closing statement filed', -1],
    ['listing', 'Listing agreement signed', 0], ['listing', 'Seller disclosure on file', 3],
  ].map(([kind, name, due], i) => ({ owner_user_id: ownerId, kind, name, due_days: due, position: i }))), 'required steps');
  await must(s.from('brokerage_document_lists').insert([
    { owner_user_id: ownerId, name: 'Buyer file', template_names: ['Buyer Representation Agreement', 'Closing Thank-You Email'], document_types: ['Purchase Agreement', 'Earnest Money Receipt', 'Agency Disclosure', 'Closing Disclosure'], position: 0 },
    { owner_user_id: ownerId, name: 'Seller file', template_names: ['Listing Agreement', 'Showing Feedback Request'], document_types: ['Listing Agreement', 'Seller Disclosure', 'Lead-Based Paint Disclosure'], position: 1 },
  ]), 'document lists');
  await must(s.from('brokerage_file_requirements').upsert({ owner_user_id: ownerId, document_types: ['Purchase Agreement', 'Earnest Money Receipt', 'Agency Disclosure', 'Closing Disclosure'] }), 'file requirements');
  await must(s.from('brokerage_workflows').insert([
    { owner_user_id: ownerId, name: 'Nudge quiet deals', trigger: 'quiet', amount: 5, notify_agent: true, notify_owner: 'escalate', escalate_days: 2 },
    { owner_user_id: ownerId, name: 'Closing in a week: files complete?', trigger: 'closing', amount: 7, notify_agent: true, notify_owner: 'now', escalate_days: 2 },
    { owner_user_id: ownerId, name: 'Overdue checklist steps', trigger: 'late_steps', amount: 2, notify_agent: true, notify_owner: 'escalate', escalate_days: 3 },
    { owner_user_id: ownerId, name: 'Missing required documents', trigger: 'missing_docs', amount: 3, notify_agent: true, notify_owner: 'escalate', escalate_days: 2 },
  ]), 'workflows');

  // ----- shared templates + a custom checklist -----
  const tpl = (kind, name, category, subject, body) => ({ owner_user_id: ownerId, kind, name, category, subject, body, description: `Brokerage standard (${MARK})`, brokerage_shared: true });
  await must(s.from('doc_templates').insert([
    tpl('email', 'Closing Thank-You Email', 'closing', 'Congratulations on your new home, {{client_first_name}}!', 'Hi {{client_first_name}},\n\nCongratulations on closing at {{property_address}}. It was a pleasure working with you. If you ever need anything, reach out to {{agent_first_name}} or our office.\n\nRiverstone Realty Group'),
    tpl('email', 'Showing Feedback Request', 'listing', 'How did the showing at {{property_address}} go?', 'Hi,\n\nThank you for showing {{property_address}}. Could you share any feedback for our seller? Even one line helps.\n\nThanks,\n{{agent_name}}'),
    tpl('email', 'Earnest Money Reminder', 'transaction', 'Earnest money due for {{property_address}}', 'Hi {{client_first_name}},\n\nA reminder that earnest money for {{property_address}} is due soon. Let me know if you need the wiring instructions confirmed by phone.\n\n{{agent_name}}'),
    tpl('email', 'One-Year Home Anniversary', 'closing', 'Happy home anniversary, {{client_first_name}}!', 'Hi {{client_first_name}},\n\nIt has been a year since you closed on {{property_address}}. Hope the house feels like home. If a friend is looking to buy or sell, we would love to help.\n\n{{agent_name}}'),
    tpl('letter', 'Buyer Representation Agreement', 'agreements', null, 'BUYER REPRESENTATION AGREEMENT (sample text, not a legal form)\n\nClient: {{client_name}}\nAgent: {{agent_name}}\nDate: {{today}}\n\nThis sample exists so the brokerage library has a letter template. Replace it with your own licensed form.'),
    tpl('letter', 'Listing Agreement', 'agreements', null, 'LISTING AGREEMENT (sample text, not a legal form)\n\nSeller: {{client_name}}\nProperty: {{property_address}}\nAgent: {{agent_name}}\nDate: {{today}}\n\nReplace with your own licensed form.'),
  ]), 'templates');
  const own = await s.from('checklist_templates').insert({ tc_user_id: ownerId, name: 'Riverstone Buyer Side (demo)', steps: STEPS.map((n, i) => ({ name: n, required: i < 4, dueDate: { mode: 'none' } })) });
  if (own.error) log('checklist template skipped:', own.error.message);
  await s.auth.admin.updateUserById(ownerId, { user_metadata: { ...owner.user_metadata, full_name: owner.user_metadata?.full_name || 'Alex Morgan (Broker)' } });

  // ----- deals -----
  // stage index 0..6; closed ones close in the past and get a commission statement
  const plan = [
    ['maya', 6, 540000], ['maya', 6, 615000], ['maya', 5, 489000], ['maya', 3, 725000], ['maya', 1, 399000],
    ['jordan', 6, 455000], ['jordan', 4, 510000], ['jordan', 2, 388000], ['jordan', 0, 640000],
    ['priya', 6, 372000], ['priya', 5, 585000], ['priya', 3, 442000], ['priya', 1, 698000],
    ['derek', 6, 905000], ['derek', 4, 1180000], ['derek', 2, 760000], ['derek', 3, 512000],
    ['sofia', 6, 433000], ['sofia', 5, 569000], ['sofia', 4, 479000], ['sofia', 2, 615000], ['sofia', 0, 350000],
  ];
  let n = 0, stmt = 0;
  const closedTx = [];
  for (const [key, stage, price] of plan) {
    const ag = agentUsers.find((a) => a.key === key);
    const agentRow = (await must(s.from('agents').select('id').eq('tc_user_id', ag.id).limit(1), 'agent lookup'))[0];
    const closed = stage === 6;
    const accepted = closed ? plus(-75 - n) : plus(-(10 + stage * 6));
    const closing = closed ? plus(-12 - (n % 9)) : plus(8 + (6 - stage) * 5);
    const street = `${100 + n * 37} ${STREETS[n % STREETS.length]}`;
    const row = {
      agent_id: agentRow.id, tc_user_id: ag.id, file_number: `RR-2026-${String(n + 1).padStart(3, '0')}`,
      property_address: `${street}, Austin, TX 787${String(10 + (n % 40))}`, purchase_price: price, status: STAGES[stage],
      checklist_template_name: 'Baseline (default)', acceptance_date: iso(accepted), closing_date: iso(closing),
      inbound_token: Math.random().toString(16).slice(2, 10), property_state: 'TX',
      ...(closed ? { closed_at: closing.toISOString() } : {}), deal_type: ['Conventional', 'Cash', 'FHA', 'VA'][n % 4],
    };
    let ins = await s.from('transactions').insert(row).select('id').single();
    if (ins.error && /deal_type|closed_at|property_state/.test(ins.error.message)) { delete row.deal_type; delete row.closed_at; delete row.property_state; ins = await s.from('transactions').insert(row).select('id').single(); }
    if (ins.error) throw new Error('deal: ' + ins.error.message);
    const txId = ins.data.id;
    const doneUpTo = closed ? STEPS.length : Math.max(0, stage - 1);
    await must(s.from('tasks').insert(STEPS.map((name, i) => ({ transaction_id: txId, name, sort_order: i, completed: i < doneUpTo, completed_at: i < doneUpTo ? plus(-(20 - i * 3)).toISOString() : null, due_date: iso(plus(-(15) + i * 8 + (n % 5))) }))), 'tasks');
    if (closed) closedTx.push({ txId, ag, price });
    n++;
  }
  log(`deals: ${n}`);

  // ----- commissions on closed deals -----
  for (const [i, c] of closedTx.entries()) {
    const gross = Math.round(c.price * 0.03 * 100);
    const [type, val] = c.ag.split;
    const fee = 295; // dollars; the app stores fees as { label, amount } in dollars
    const share = type === 'percent' ? Math.round((gross * val) / 100) : type === 'flat_agent' ? val * 100 : gross - val * 100; // agent's share before fees
    const agentNet = share - fee * 100;
    const status = ['paid', 'paid', 'accepted', 'proposed', 'paid', 'change_requested'][i % 6];
    const r = await s.from('deal_commissions').insert({ transaction_id: c.txId, owner_user_id: ownerId, agent_user_id: c.ag.id, statement_number: `RR-${String(++stmt).padStart(4, '0')}`, gross_cents: gross, split_type: type, split_value: val, deductions: [{ label: 'Transaction fee', amount: fee }], agent_net_cents: agentNet, brokerage_net_cents: gross - agentNet, status, paid_on: status === 'paid' ? iso(plus(-5 - i)) : null, change_note: status === 'change_requested' ? 'Can we split the referral fee differently on this one?' : null });
    if (r.error) { log('commission skipped:', r.error.message); break; }
  }

  // ----- file reviews -----
  for (const [i, c] of closedTx.slice(0, 4).entries()) {
    const r = await s.from('brokerage_file_reviews').insert({ owner_user_id: ownerId, transaction_id: c.txId, status: i === 3 ? 'flagged' : 'reviewed', note: i === 3 ? 'Closing disclosure missing from the file.' : null });
    if (r.error) { log('reviews skipped:', r.error.message); break; }
  }

  // ----- broker <-> agent messages -----
  const msgs = [];
  agentUsers.slice(0, 3).forEach((a, i) => {
    const lines = [[ownerId, 'Welcome to the brokerage workspace. Shout if you need anything on your first file.'], [a.id, 'Thanks! Quick question: where do I upload the agency disclosure?'], [ownerId, 'On the deal under Documents. It also ticks the required step for you.']];
    lines.forEach(([sender, body], j) => msgs.push({ owner_user_id: ownerId, agent_user_id: a.id, sender_id: sender, body, created_at: new Date(plus(-(6 - i)).getTime() + j * 3600000).toISOString(), read_at: sender === ownerId || i === 0 ? plus(-1).toISOString() : null }));
  });
  const m = await s.from('brokerage_messages').insert(msgs);
  if (m.error) log('messages skipped:', m.error.message);

  log('Done. Sign in as', OWNER_EMAIL, 'to look around.');
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
