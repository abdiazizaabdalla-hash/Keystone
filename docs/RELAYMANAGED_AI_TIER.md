# RelayManaged service levels: AI and Plus (PLANNED, nothing here is built)

Two ways to buy the same platform. Both are paid 30% when the file starts (`MANAGED_UPFRONT_PERCENT`, 0 while testing) and the rest at closing.

| | RelayManaged AI | RelayManaged Plus |
|---|---|---|
| Who works the file | AI engine; agent or brokerage approves flagged items | AI engine plus an assigned human coordinator |
| Price per closing (proposed) | $300 | $500 (today's default; coordinator payout $150) |
| Coordinator payout | none | $150 now; test lower once the AI does the routine work |

Prices are hypotheses to test, not validated.

## Reuse (BUILT, but off on Managed)
`src/lib/automation/*`: proposal-only AI (Haiku 5.5), approvals, alerts, token cap, inbound email (`/api/email/inbound`), contract extraction (Sonnet 5.5, env overridable). `automation` is forced off on Managed in `features.ts`.

## Design
1. `managed_requests.service_level` ('ai' | 'plus', default 'plus') and per-level pricing in `pricingFor`.
2. AI level skips the offer round. No coordinator row, no payout row. Journey stages: Sent, Set up, In progress, Closing, Paid (no Matched).
3. Closing for AI: the agent or brokerage confirms alone; invoice at closing; deposit logic unchanged.
4. Automation enabled per managed file where service_level = 'ai' (flag stays off elsewhere). The AI proposes; the agent approves in a queue and a daily digest. Nothing is sent to third parties without approval until a later level is chosen deliberately.
5. Hand-off screen and brokerage default (override per file). "Upgrade to Plus" on an AI file charges the difference and opens an offer round.
6. Metrics: approval rate, share of routine work with no human touch, cost per closing (aiUsage already logs tokens).

## Models (env overridable)
- Haiku 5.5: classification, inbound email reading, deadline and missing-document checks.
- Sonnet 5.5: contract extraction, drafts that go out under the agent's name.
- Opus 5.5: rare escalations only.
Estimated model cost is under $2 per closing, usually well under $1.

## Open risks
- Texas licensing and contractor-classification review before marketing "AI-managed" coordination.
- The Vercel Hobby cron is daily; deadline monitoring needs a more frequent schedule (paid plan or an external scheduler).
- Automation currently has an approval step by design; calling a file "autonomous" must match what the product does.
