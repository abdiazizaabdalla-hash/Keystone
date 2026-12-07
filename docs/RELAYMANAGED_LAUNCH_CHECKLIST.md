# RelayManaged launch checklist

Kept honest: BUILT means it is in the code and tested locally. PLANNED means it still has to be done. Nothing here has been pushed.

## BUILT (local, branch managed/integration)
- Public site (Home, How It Works, Coordinators, Careers, Contact) in the original look, on relaymanaged.com when deployed.
- Managed-only signed-in app: own home, menu and role tour; Relay's setup, plans and tours never appear.
- Six-stage journey (Requested, Matched, Set up, In progress, Closing, Paid) on the home screen and at the top of every file; next-step queue.
- File screens (documents, e-sign, checklist, messages) are Relay's own, with the Managed panel and closing confirmation.
- Matching, offers, atomic accept, closing confirmation from both sides, settlement ($500 fee / $150 payout defaults), admin tools.
- Separate dev database and demo data (`seed:managed-dev`, `seed:managed-demo`).

- Relay customers use their same login: access is decided by role (visitor, applied coordinator, active coordinator, client, admin); you approve coordinators by hand and see their Relay history.
- Automation and Templates are forced off on this brand.
- Payments page, payout waits (not onboarded or balance short), admin release. See docs/RELAYMANAGED_PAYMENTS.md.

## PLANNED before the first real customer (needs you)
1. Careers and Contact forms: BUILT locally (`/api/leads`, Leads tab in Operations). Run `add-managed-leads.sql` in the dev project to test, and in production before launch (additive).
2. Vercel: project `relaymanaged` env vars (NEXT_PUBLIC_BRAND=managed, NEXT_PUBLIC_APP_URL=https://relaymanaged.com, feature flags). Decide the database: a separate production Supabase for RelayManaged is recommended; sharing the live keystone database means shared logins and data.
3. Keep `managed_handoff` OFF in production until 5 coordinators are active.
4. Resend: verify the relaymanaged.com sending domain.
5. Stripe: test-mode run of fee invoice and coordinator payout; coordinator Stripe accounts need transfers. Live keys only after your approval.
6. Legal: contractor agreement for coordinators, terms and privacy for brokerages (have a lawyer review).
7. Vercel Pro (Hobby is non-commercial) before charging anyone.
8. Run the full local test pass with all four roles and fix anything found.
9. Security: 2FA for brokers/admins, enforce CSP (currently report-only), brokerage security overview one-pager.

## BACKLOG (kept for later, not built)
- Team applications: let a team or company apply and be given transactions as a group (several coordinators under one account, one capacity and payout). Today every coordinator is an individual. The Careers form already asks for monthly volume up to 10,000 so teams can describe themselves.
