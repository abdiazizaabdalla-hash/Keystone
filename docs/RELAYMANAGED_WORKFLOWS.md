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
