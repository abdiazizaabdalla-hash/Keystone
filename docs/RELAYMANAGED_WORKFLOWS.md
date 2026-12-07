# RelayManaged workflows (BUILT unless marked PLANNED)

One login system shared with relaytc.com. What each person sees depends on their role (`/api/managed/me`).

## Agent (and independent agent)
1. Home: Start a transaction or Start a listing. Upload the purchase contract or listing agreement; Relay reads it (city, state, deal type, side, dates, parties).
2. Create. The file is sent to a coordinator automatically (checkbox on by default). Only a missing city, state or date is ever asked for.
3. File page: "Sent. Waiting for a coordinator." Then a ✓ bubble with the coordinator's name and a profile button.
4. Approves setup ("Everything looks good"), watches the six stages, confirms closing after the coordinator does.
5. Invoice ($500 by default, net 14) appears on the closed file and in Payments. Online payment is PLANNED (Stripe off); admin can record a payment.
- Never sees: Commission, brokerage invoices, coordinator invoices, payouts.

## Brokerage owner
- Hands off any rostered agent's file from Home (picker), pays the fee, sees all files they handed off or pay for. Same invoice and Payments views.

## Coordinator (TC)
1. Applies (states, deal types, capacity). Admin approves by hand (Operations → Coordinators).
2. Home: next steps on the right. New offers (location, deal type, side, key date, payout, time left, capacity) → Accept or Pass.
3. Accept opens the file with a review panel (read contract, check dates, add to calendar).
4. Works the file in the normal file screens; sees who handed it off and their agent profile; confirms closing first; payout waits until Stripe is connected and funded (PLANNED live).
- Never sees: start a file, send a file, fees, invoices. A coordinator never creates deals on RelayManaged, subscribed or not (New deal and Import are hidden and the API refuses). Approved coordinators work accepted files fully with no Relay subscription.
- Relay link: accepted files also appear in the same person's relaytc.com account (separate sign-in, same email). With a Relay plan they get automation and templates there. Pay, closing and payouts stay on RelayManaged. The "Run on Relay" tab explains this.
- Everyone can edit their profile (name, business name, phone; coordinators also bio, years, website, photo link) from the account menu → Your profile.

## Admin
- Operations: files, coordinators (approve, pause), leads, money (release waiting payouts, record payments), pricing, audit.

## Validate
`npm run validate:managed` runs the whole chain against the local site and prints PASS or FAIL per step.

## Account setup, by account type (BUILT)

- **Sign up** (`/auth?mode=signup`): "Agent or brokerage" or "Coordinator". Agents and brokerages can always sign up on Managed; coordinators sign up, then apply.
- **Agent / brokerage first run**: setup checklist (name, phone, brokerage, photo, first file). Settings show only the calendar connection. No fee settings, no Payments setup.
- **Coordinator first run**: apply (states, deal types, capacity, bio), admin approval, then setup checklist (profile, photo, capacity, calendar). Settings keep customizable checklist rules.
- **Capacity**: coordinators change files per month and "taking new files" on their home page (`/api/managed/capacity`).
- **Profile tab**: next to Payments for everyone; photo upload (png/jpeg/webp, 2 MB) stored in the `managed-avatars` bucket (created on first upload).
- **Demo avatars**: `public/avatars/*.svg`, applied to every seeded test account by `npm run seed:managed-dev`.
- Coordinator fees are not shown in agent profiles or on the Agents page; coordinators are paid through RelayManaged.

- **Brokerage signup**: third signup option; tagged server-side (`managed_account: brokerage`). Roster page: invite agents by email, agents accept/decline/leave, owner removes. Accepted agents' hand-offs are billed to the brokerage. No Relay plan or workspace is granted.
- Newly accepted files appear in the coordinator's "Your next steps" at once (review and add dates to calendar).

## Paying up front (BUILT, off for testing)
- Each file is paid **split** (deposit when a coordinator accepts, rest at closing) or **in full** up front. Agents and brokerages choose on the Payments page; it applies to files handed off afterward and is stored on the request (`payment_option`, `upfront_cents`).
- The deposit share is `MANAGED_UPFRONT_PERCENT`. **Unset or 0 = nothing due up front (testing).** Set it to 30 for the recommended 30/70 split. With it at 0, "pay in full" also charges nothing up front.
- The deposit is billed once on acceptance (`collectDeposit`, idempotent, ledger kind `deposit`); the closing invoice is the fee minus the deposit, and is skipped when the fee was paid in full. With Stripe off the deposit is a manual invoice like any other.
- Needs `add-managed-upfront.sql` (guarded). Without it, files still go out and everything is due at closing.
- A deposit does not block the coordinator; an unpaid deposit is a reminder only (PLANNED: hold the assignment until it is paid).

## PLANNED (payments)
- Prepaid brokerage balance with auto-replenish and monthly statements; monthly consolidated billing for larger brokerages.
- Cancellation and refund policy based on work completed.
- Deposit-paid gate before a coordinator starts; charging a saved card automatically at the closing milestone.

## Hold a file (BUILT)
- Either side of a matched, unclosed file can put it on hold (with a reason) and resume it. The other side is notified. A held file asks nothing of anyone, cannot be confirmed closed, and cannot settle or pay out. It shows in an "On hold" group on the home screen.
- Needs `add-managed-hold.sql`. Without it the lists still load and the hold button explains the update is needed.
- File tiles now show closing or list date with days remaining, the agent or coordinator name, side, fee or payout, stage and next step.
