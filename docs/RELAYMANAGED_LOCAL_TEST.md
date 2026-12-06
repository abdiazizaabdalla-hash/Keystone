# RelayManaged: separate local test system

Nothing here touches the live Relay database (keystone), relay-test, Stripe live mode or real email. Nothing is pushed.

## What is separate
| | Relay (live) | RelayManaged local test |
|---|---|---|
| Database | keystone | relaymanaged-dev (`aivkspujmygjmssnrydm`) |
| Folder | ~/keystone | ~/relaymanaged-app (a detached git worktree of `managed/integration`) |
| Port | 3000 | 3200 |
| Env file | keystone/.env.local | relaymanaged-app/.env.local (its own) |
| Stripe / email | n/a | off (or sk_test / test outbox) |

`npm run dev:managed` runs `scripts/check-managed-dev-env.mjs` first. It only starts when the database is exactly
relaymanaged-dev and refuses if the live project or relay-test shows up in any env value.

## One-time setup (Terminal, on your Mac)
1. `cd ~/keystone && git worktree add --detach ~/relaymanaged-app managed/integration` (detached: git does not allow one branch in two folders). To pick up new work later: `cd ~/relaymanaged-app && git checkout --detach managed/integration`. Never commit in this folder.
2. `cd ~/relaymanaged-app && npm install`
3. Create `~/relaymanaged-app/.env.local` with (keys from relaymanaged-dev > Project Settings > API Keys > Legacy):
```
NEXT_PUBLIC_SUPABASE_URL=https://aivkspujmygjmssnrydm.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<legacy anon key of relaymanaged-dev>
SUPABASE_SERVICE_ROLE_KEY=<legacy service_role key of relaymanaged-dev>
NEXT_PUBLIC_BRAND=managed
RELAY_FEATURES=agent_workspace,automation,templates,brokerage,managed
NEXT_PUBLIC_RELAY_FEATURES=agent_workspace,automation,templates,brokerage,managed
NEXT_PUBLIC_APP_URL=http://localhost:3200
NEXT_PUBLIC_SUPPORT_EMAIL=relaytransactions@gmail.com
CRON_SECRET=<any long random text, local only>
```
   Leave STRIPE_SECRET_KEY, RESEND_API_KEY and ANTHROPIC_API_KEY out for now (AI contract reading needs a key; add one only when you want to test it, it costs credit).
4. In relaymanaged-dev: private bucket `transaction-documents`; Confirm email off; Site URL and redirect URLs for http://localhost:3200.
5. `npm run seed:managed-dev` (creates 7 test accounts; logins go to `.local-accounts.txt`).
6. `npm run dev:managed`, open http://localhost:3200.

## Test accounts (password in .local-accounts.txt)
admin@, broker@, agent@ (on the broker's roster), agent2@ (independent), tc1@ and tc2@ (active managed coordinators), tc3@ (applied, waiting for approval), all `@managed.local`.

## Two modes (feature switch `managed_handoff`)
- **Recruiting mode** (what the first push will be): `managed` on, `managed_handoff` OFF. Public pages at `/`, `/for-coordinators`, `/careers`; coordinators can sign up and apply; agents and brokers see "Hand-offs open soon" and the hand-off API answers 403.
- **Full mode**: add `managed_handoff` to BOTH `RELAY_FEATURES` and `NEXT_PUBLIC_RELAY_FEATURES` in `.env.local`, then restart `npm run dev:managed`. Needed for the hand-off flow below.

## Flow to test, in order
1. agent@ (or broker@) sends a request with no file. Check the redacted offer reaches tc1@ and tc2@ (not tc3@).
2. tc1@ accepts. Check tc2@ loses the offer, and agent@ is told.
3. agent@ creates the file with Relay's own forms (agreement upload, AI read if a key is set).
4. agent@ or broker@ ticks "Everything looks good". The TC then sees the file.
5. Open the file as tc1@: tabs, documents, e-sign request, messages. DMs between agent@ and tc1@.
6. Closing: both sides confirm; the ledger row is written; Stripe stays off locally.
7. admin@: Files, Coordinators (approve tc3@), Pricing, Reports, Audit.

## Safety
- Run `git worktree list` to see both folders; `~/keystone` stays on its own branch.
- If the check ever prints a live address, stop and fix the env file. It will not start.
- Test data lives only in relaymanaged-dev and never moves to live.


## Demo data

After `npm run seed:managed-dev` (accounts), run `npm run seed:managed-demo` to fill every account with files, a listing, checklists, documents, messages and Managed requests in every stage. Add `-- --reset` to rebuild it. It only runs against relaymanaged-dev (the start check refuses anything else).

Also required in `.env.local`: `STRIPE_SECRET_KEY=sk_test_placeholder_not_a_real_key` (any `sk_test_` value; never a live key).

Also run `add-managed-leads.sql` once in the dev project's SQL Editor (Careers and Contact submissions), before `seed:managed-demo`.
