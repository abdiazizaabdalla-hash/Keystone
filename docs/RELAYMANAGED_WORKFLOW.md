# RelayManaged workflow (as built on branch `managed/integration`)

Everything is behind the `managed` feature flag (`RELAY_FEATURES` / `NEXT_PUBLIC_RELAY_FEATURES`). Off = every managed page and route answers 404. Migration `add-managed-service.sql` is written and tested on a scratch Postgres but NOT applied to any database. Stripe is test mode only (`lib/managed/rails.ts` refuses a live key unless `MANAGED_STRIPE_LIVE=1`).

## Who does what
- **Agent or brokerage agent** (workspace account): creates the transaction or listing with Relay's normal forms, then uses the "Hand off to RelayManaged" card on that file. Payer is the brokerage owner when the agent has an active brokerage link, otherwise the agent.
- **Coordinator** (any Relay coordinator account, paying or not): applies on `/dashboard/managed`; admin approves to the waitlist, then activates. Offers appear on the same page. Accepting adds them to the file like Relay's own coordinator invite, so the file opens in their normal Transactions or Listings. One login for their own relaytc.com work and managed files.
- **Admin**: `/dashboard/admin/managed` (Files, Coordinators, Money, Audit). Assign/reassign, fresh offer rounds, pricing per file, dispute/pause, cancel, approvals.

## Lifecycle
1. **Hand-off** -> `managed_requests` row (`submitted`), fee and payout copied from `managed_pricing` for that payer (default $500 / $190).
2. **Offers**: best-fit 3 active coordinators (state, deal type, capacity, availability; ranked by load, time since last file, experience). 24h to accept. Offer shows city, deal type, side, key date, payout only.
3. **Accept**: database function `managed_accept_offer` locks the request; first wins, others see "gone". Expired or declined offers roll to the next 3. Nobody left = `unfilled` (admin alerted in the Files tab).
4. **Work**: in the standard Relay file screen. Client may ask for a different coordinator until the first checklist task is completed.
5. **Closing**: coordinator presses "Confirm closed and delivered" (file -> `awaiting_confirmation`). The agent or brokerage presses "Confirm closed and satisfied". If the client does not answer within 5 business days it is confirmed automatically (cron), unless the file is disputed or paused.
6. **Settlement (both confirmed)**: the file is closed and marked paid; the payer is invoiced (Stripe Invoice, per-file at closing); the coordinator is paid by Stripe Transfer to their connected account. Unique idempotency keys in `managed_ledger` make a retry safe. A coordinator who has not finished Stripe Connect still closes: the payout waits and the daily job releases it when they connect.

## Money details to know
- The platform pays the coordinator from its Stripe balance and invoices the payer; it does not wait for the payer to pay. In live mode the balance must be funded.
- Relay's existing Connect integration (Standard accounts, direct charges) is unchanged. Transfers to a Standard connected account need that account's `transfers` capability: verify in test mode before any live use.
- Retention fees: `retention_cents` is reserved and subtracted from the payout when set; no UI yet.

## Added since first cut
- **Brokerage owner hand-off:** a brokerage owner can hand off a file owned by an agent on their active roster (the owner shown on that agent's file screen). The agent stays the file's owner; the brokerage owner is the payer.
- **Bell notifications** (existing notification types, respecting muted types): offers, accepted, closing confirmation requested, closed (invoice / payout).
- **Stripe webhook** (`/api/stripe/webhook`): `invoice.paid` records `paid_at` on the managed ledger. A full refund of a managed invoice no longer triggers Relay's subscription-refund suspension (it would have suspended the payer); lookup failures fail safe.
- **Admin pricing** per file (fee, payout, retention) in the Files tab.

## File creation after a coordinator accepts (built)
1. The agent (or broker) requests a coordinator with only city, state, type, side and key date. No file exists yet.
2. A coordinator accepts. The agent gets a notification: upload the agreement.
3. The agent lands on Relay's own new-transaction (or new-listing) form with `?managed=<request>`: the same agreement upload, AI read, fields, checklist and automations.
4. The agent ticks "Everything looks good" and creates the file; the coordinator is added to it. A broker/agent can also tick the checkmark later from the file's RelayManaged card; the coordinator sees "✓ approved".
5. Messages inside the deal and Direct Messages are Relay's own. The coordinator is added to the agent's Agents list at acceptance, so DMs work before the file exists.
White look: set `NEXT_PUBLIC_BRAND=managed` on the second Vercel project (scoped CSS at the end of `globals.css`). Not yet checked visually on every screen.

## Needs before live
Add `invoice.paid` to the events the platform webhook endpoint listens for in Stripe (a Stripe change: not done).

## Not built
Email notifications (bell only); reports; per-payer default pricing screen (API exists); a hand-off picker outside the file screens.
