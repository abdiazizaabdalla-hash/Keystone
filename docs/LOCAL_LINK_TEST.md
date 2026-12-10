# Test RelayTC <-> RelayManaged on localhost (before anything is pushed)

Two checkouts run side by side:
- **Managed**: `~/keystone` (branch `managed/integration`), port 3000
- **Relay**: `~/keystone/.worktrees/relay-link` (branch `relay/managed-link`), port 3001. Run it with webpack: `npx next dev -p 3001 --webpack` (Turbopack rejects the shared node_modules link; or run `npm install` inside the worktree and use plain `npm run dev -- -p 3001`).

WARNING: both `.env.local` files point at LIVE databases (Managed: relaymanaged-dev, which is the production Managed DB; Relay: the production Relay DB). Use throwaway accounts only. Anything you create is real rows in a real database. Delete the test rows afterwards.

## Env (same secret on both sides)
Managed `.env.local` add: `MANAGED_LINK_SECRET=local-test-secret-0123456789`, `RELAY_SITE_URL=http://localhost:3001`, `MANAGED_SITE_URL=http://localhost:3000`, `MANAGED_PAYOUT_ANCHOR=<today's date as YYYY-MM-DD>` (to make today a payout day).
Relay `.env.local` add: `MANAGED_LINK_SECRET=local-test-secret-0123456789`, `MANAGED_SITE_URL=http://localhost:3000`, `RELAY_SITE_URL=http://localhost:3001`, `NEXT_PUBLIC_MANAGED_HANDOFF_BUTTON=1`.

Run: `cd ~/keystone && npm run dev -- -p 3000` and, in another Terminal, `cd ~/keystone/.worktrees/relay-link && npx next dev -p 3001 --webpack`.

## Checks
**Coordinator linking**
1. On :3000 a throwaway coordinator signs the v5 agreement (answer No to "licence"). No "Start receiving files" step exists; the checklist ends at the agreement.
2. Relay tab -> "Link my Relay account" -> opens :3001. Sign up a NEW throwaway Relay account (starts the Relay trial) and confirm. Back on :3000, "Check my status" shows linked, plan "trial".
3. With an accepted managed transaction, press "Send my managed files to Relay". On :3001 the transaction appears with its agent and checklist.
4. Tick a checklist task on :3000; reload :3001: same task ticked.
5. On :3001 the imported agent does not use up one of the 3 agent profiles (Account page, "Agent profiles").

**Agent hand-off (paying agents only)**
6. Relay account on a trial or free Starter: no "Hand off a file within RelayManaged" box on a transaction. In Supabase set that throwaway user's `app_metadata.plan` to `pro`: the box appears. Click it -> :3000/link -> sign in as the agent -> a request is created.
7. On :3000 the agent creates the file with the AI contract upload (same screen as Relay), and the file shows the managed status card (finding a coordinator / matched).

**Completion and pay**
8. Coordinator presses "Mark Clear to Close", agent presses "Confirm Clear to Close". With `MANAGED_PAYOUT_ANCHOR` set to today the payout is attempted now (needs Stripe test mode); with a different anchor the payout shows "Paid in the payout run on <date>".
9. Run `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/managed` on a payout day: waiting payouts are released. On any other day it releases nothing.

Validate, then: push `relay/managed-link` and merge it to `main` (small branch); push `managed/integration` for relaymanaged.com.
