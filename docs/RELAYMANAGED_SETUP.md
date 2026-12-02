# RelayManaged: Supabase, Vercel and GitHub setup

**One repo, one database, two Vercel projects.** RelayManaged is the same code as Relay with the `managed` feature on and a white look. Keeping one repo and one Supabase project is what lets a coordinator use one login for relaytc.com and RelayManaged, and keeps both sets of file screens identical. A separate repo would be a copy that drifts. Only do that if you want a separate team to own it.

## 1. GitHub
1. Keep the existing Relay repo. Nothing new to create.
2. The work is on the local branch `managed/integration`. When you are ready: `git push -u origin managed/integration`, then open a pull request into main. Do not merge until step 5 passes on a Preview.

## 2. Supabase (existing Relay project)
1. Nothing to create. RelayManaged uses the same project and the same logins.
2. Take a backup first: Project Settings > Database > Backups (or run a manual dump).
3. Apply `add-managed-service.sql`: Supabase > SQL Editor > paste the file > Run. It only adds new `managed_*` tables, one sequence and one function. It changes no existing table. It is safe to run twice.
4. Confirm: Table Editor shows `managed_requests`, `managed_offers`, `managed_coordinators`, `managed_ledger`, `managed_audit`.
5. Authentication > URL Configuration: add the new domain (and `https://*.vercel.app` preview) to Redirect URLs. Add the new domain to Site URL only if it should be the default.

## 3. Vercel (a second project)
1. Add New > Project > import the same GitHub repo. Name it `relaymanaged`. Leave the existing relaytc project as it is.
2. Production branch: `main`. While testing, deploy the `managed/integration` branch as a Preview.
3. Environment variables (copy every value from the Relay project, then add or change these):
   - `NEXT_PUBLIC_BRAND` = `managed` (white look)
   - `RELAY_FEATURES` and `NEXT_PUBLIC_RELAY_FEATURES` = your existing list plus `managed`
   - `CRON_SECRET` = a new random string (the daily job runs `/api/cron/managed`)
   - Keep the same `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`
   - Stripe: **test keys only** until you approve going live. Never `MANAGED_STRIPE_LIVE`.
4. Settings > Domains: add the RelayManaged domain once you buy it, and set the DNS records Vercel shows.
5. On the relaytc.com project, do **not** add `managed` to its flags unless you want the Managed tab there too (it will show for coordinators and agents who use it).

## 4. Stripe (test mode, needs your OK first)
1. Developers > Webhooks: add `invoice.paid` to the events the platform endpoint receives.
2. Confirm in test mode that a Transfer to a Standard connected account works (needs the `transfers` capability).
3. Before live: fund the platform balance, because coordinators are paid before the brokerage pays the invoice.

## 5. First test (on a Preview, never relaytc.com)
1. Turn on the Preview, sign in as an admin, open Managed admin, approve a coordinator.
2. As an agent: Managed > Request a coordinator. As the coordinator: accept the offer.
3. As the agent: open the notification, upload the purchase agreement, check the details, tick "Everything looks good", create the file.
4. Message each other inside the deal and from Messages. Confirm closing from both sides.
