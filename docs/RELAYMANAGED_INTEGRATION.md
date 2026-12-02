# RelayManaged inside Relay: integration design

Status: DESIGN ONLY. Nothing below is built yet. Local branch `managed/integration`; nothing pushed; Stripe work is test mode only until approved.

## Principle
A managed file is a normal Relay transaction or listing. It is owned by the agent (or brokerage), and the assigned coordinator is added through the same coordinator-access mechanism Relay already uses (`listing_coordinators`, deal coordinator invites). So the file screen, tabs, documents, e-sign, tasks and messages are exactly TransactionDetail.tsx and ListingDetail.tsx, not a copy.

## Mapping (existing Relay pieces reused)
| Need | Reuse |
|---|---|
| Transaction/listing screens, tabs, documents | TransactionDetail.tsx (4,837 lines), ListingDetail.tsx (2,854 lines) |
| Agents with their own accounts, under a brokerage or solo | agent portal users (app_metadata.role), `transaction_agents`, brokerage roster/org tables, agent workspace |
| TC merges managed work with a paying relaytc.com account | same Supabase user: accepting a managed file adds the file to the TC's existing Relay dashboard; no second login |
| Brokerage view of delegated files | brokerage oversight (`/api/oversight/*`, BrokerageFileReview) |
| TC payout rails | Stripe Connect (`lib/stripeConnect.ts`, `connected_accounts`, ConnectStripe.tsx) |
| Brokerage invoice | workspace_invoices / lines (`lib/stripeConnect.ts` workspace invoice pay URLs) |

## New (to build)
1. Migration `add-managed-service.sql`: `managed_requests` (links transaction/listing id, brokerage/agent owner, state, deal type, fee, payout, status), `managed_offers`, `managed_assignments`, `managed_closing_confirmations` (party, user, at), `managed_payouts` (request, tc, amount, stripe_transfer_id, status), `managed_audit`. RLS off by default like Relay's lockdown file; all access through service-role routes + `authorize.ts`.
2. Role/flag: `managed_admin` in app_metadata; feature flag `managed_service`; agents get a "Hand off to RelayManaged" action that creates the transaction/listing in their own workspace first (their normal Relay form), then the managed request.
3. Pairing engine: port `matching.ts` / `offers.ts` from the prototype (tested, 15 tests). Redacted offers until accept; accept atomically adds the TC as coordinator on the file.
4. Closing + payment flow:
   - After closing, both parties confirm: the TC marks "closed and delivered", the agent/brokerage confirms "closed and satisfied".
   - When both confirmations exist: mark file closed, mark payout `due`, create brokerage invoice for the file fee, then transfer the TC payout.
   - TC payout via Stripe Connect transfer to the TC's connected account (needs the TC to finish Connect onboarding; unpaid payouts wait as `due`).
   - Brokerage invoiced per file ($500 default) through the existing workspace invoice flow; agent-owned files invoice the agent.
   - Idempotency key per request so a retry never double-pays; every step written to `managed_audit`.
5. Waitlist/contract states for TCs and brokerage agreements (admin console, ported from prototype).
6. Light "managed" skin as a route-group wrapper only; inner file screens keep Relay's look.

## Open decisions (need Abdi)
- Who is the payer of record: separate RelayManaged Stripe account (preferred, you said "probably separate") or Relay's. This decides which keys the transfers use.
- Brokerage invoiced at confirmation, or monthly consolidated? (Design assumes per-file at confirmation.)
- If the brokerage never confirms: auto-confirm after N days? (Suggest 5 business days with admin override.)
- Agent solo accounts: who pays the $500 when no brokerage is involved? (Assumed: the agent.)

## Build order
A. Migration + types + feature flag. B. Pairing + offers + accept-as-coordinator. C. Hand-off action in agent and brokerage views. D. Admin console. E. Closing confirmations + payout ledger (Stripe stubbed). F. Stripe test-mode transfers and invoices. G. Review pass, tests, runbook.
