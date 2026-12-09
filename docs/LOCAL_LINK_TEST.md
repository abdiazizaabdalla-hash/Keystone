# Test full RelayTC <-> RelayManaged linking on localhost

Two checkouts run side by side:
- **Managed**: `~/keystone` (branch `managed/integration`), port 3000
- **Relay**: `~/keystone/.worktrees/relay-link` (branch `relay/managed-link`), port 3001

WARNING: `.env.local` in this repo points at the LIVE Relay database. For Relay (port 3001) point it at a test Supabase project, or accept that the test creates a real agent and transaction in a real (your own) test account. Use a throwaway account.

## Env (both sides, same secret)
Managed `.env.local`: `NEXT_PUBLIC_BRAND=managed`, `MANAGED_LINK_SECRET=local-test-secret-123456`, `RELAY_SITE_URL=http://localhost:3001`, `MANAGED_SITE_URL=http://localhost:3000`
Relay `.env.local`: `MANAGED_LINK_SECRET=local-test-secret-123456`, `MANAGED_SITE_URL=http://localhost:3000`, `RELAY_SITE_URL=http://localhost:3001`, `NEXT_PUBLIC_MANAGED_HANDOFF_BUTTON=1`

Run: `cd ~/keystone && npm run dev -- -p 3000` and `cd ~/keystone/.worktrees/relay-link && npm run dev -- -p 3001`.

## Checks
1. Coordinator signs in on :3000 -> Relay tab -> "Link my Relay account" -> :3001 sign in/up with a paid-plan test account -> confirm. Back on :3000, "Check my status" shows linked + plan.
2. Give the Relay test account a paid plan (set `app_metadata.plan` to `pro` in Supabase) then "Check my status" again.
3. With an accepted managed transaction, "Send my managed files to Relay". On :3001 the transaction appears with the managed file number, agent and checklist.
4. Tick a checklist task on :3000; reload :3001, same task is ticked (sync runs on every change).
5. Free plan: step 3 reports the plan message and nothing is created.
6. Agent side: on :3001 open a transaction, "Hand off a file within RelayManaged" opens :3000/link, sign in as the agent with the same email, request is created.

Validate, then push `relay/managed-link` and merge to `main` (small branch). Managed deploys from `managed/integration`.
