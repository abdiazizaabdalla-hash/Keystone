# RelayManaged payments: how it is wired (nothing here is live)

## One login, one Stripe platform
- RelayManaged and relaytc.com share one Supabase project (same logins) and one Stripe platform account. Relay coordinators who already connected Stripe are paid with no re-onboarding.
- Managed money is tagged: every invoice and transfer carries `managed_request_id` metadata and the transfer group `managed:<request id>`. Relay's subscription webhook never treats a managed refund as a cancelled plan (see `lib/managed/webhook.ts`).

## Keys (environment variables)
| Variable | Where | Purpose |
|---|---|---|
| `STRIPE_SECRET_KEY` | local, Vercel | The platform key. Local must be `sk_test_...`. A value containing `placeholder` counts as "Stripe off". |
| `STRIPE_WEBHOOK_SECRET` | Vercel | Existing Relay webhook; it already receives managed `invoice.paid`. |
| `MANAGED_STRIPE_LIVE=1` | Vercel production only | The one switch that lets managed payments use a live key. Absent = test mode only. |
No new keys are needed to go live. A separate platform later would add `MANAGED_STRIPE_SECRET_KEY` and its own webhook; that is a planned change, not built.

## The money flow
1. A file is handed off; the payer's pricing is fixed on the request ($500 fee, $190 payout by default; per-customer overrides in Operations).
2. Both sides confirm the closing (the client side confirms automatically after 5 business days unless disputed or paused).
3. Settlement runs once (unique idempotency keys): the payer gets a Stripe Invoice (net 14 days); the coordinator gets a Stripe Transfer from the platform balance.
4. A payout never fails the file. It WAITS when the coordinator has not connected Stripe or the platform balance is short. Waiting payouts are sent automatically when the coordinator opens Payments after connecting, or by an administrator with "Release waiting payouts" (Operations, Reports).
5. `invoice.paid` marks the invoice paid; Payments shows Paid and the invoice link.

## Why the balance matters
A transfer uses money already in the platform's Stripe balance. Payers are invoiced at closing and pay later, so keep enough available balance for upcoming payouts (about $190 per closing transaction and $90 per closing listing) until invoices catch up.

## Before going live (needs you)
Test-mode run with real test keys: connect a test coordinator, close a file, pay the test invoice, release a waiting payout. Then set `MANAGED_STRIPE_LIVE=1` with live keys on the relaymanaged Vercel project, only when you decide.
