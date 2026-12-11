# TableFlow — reservations and seating for Saffron Table

A guest booking page and a live host floor for one restaurant. Built solo in the Stark Vibe-a-thon (11 Dec 2026, 90 minutes) for the problem: *"Design a solution to improve restaurant table reservations and seating management."*

## Problem understanding

Guests need a time that is really free for their party, not a slot that turns out to be double-booked. Hosts need one live view of the floor so they can seat booked guests, fit walk-ins and free tables from no-shows without wasting big tables on small parties.

**Users**
- **Guest:** books a table, gets a reference, later finds or cancels the booking with reference + phone.
- **Host / staff:** sees today's floor and reservations, seats arrivals, completes tables, cancels, marks no-shows, adds walk-ins.

**Hidden edge cases the solution must handle:** double booking, overlapping 90-minute turns, party bigger than any table, walk-ins when the floor is full, no-shows, late arrivals, parties that overstay, opening hours and last seating, past times, duplicate submits.

## Approach

1. **Time, not slots, is the resource.** A booking holds a table from start to start + turn time. Two bookings clash when their time ranges overlap on the same table. Availability is computed from that, never stored.
2. **Table status is derived** from reservations and the current time (free, reserved, seated, done, late). Nothing to get out of sync.
3. **Assign at booking.** The smallest free table that fits the party for the full turn is assigned when the guest confirms, so a 2-person booking never takes the 10-seat table.
4. **Rules stay pure.** Reservation rules live in `src/lib/reservations.ts`. Order checks live in `src/lib/orders.ts`, bill math in `src/lib/bill.ts`, and simulated charges in `src/lib/payments.ts`. Each returns `ok` or a coded failure (`invalid` → 400, `not_found` → 404, `conflict` → 409). Settings live in `src/lib/config.ts`.
5. **Safe writes.** SQLite (`data/tableflow.db`, Node's built-in `node:sqlite`). Each booking or host action reads, checks the rules and writes in one `BEGIN IMMEDIATE` transaction. A trigger refuses two booked or seated rows that overlap on the same table, and the reference and request id are unique, so if a rule ever slipped, the write rolls back and the caller gets 409. Simultaneous bookings for the last table give exactly one winner. The schema is migrated (tracked with `PRAGMA user_version`) and seeded on first run; an older `data/store.json` is imported once.
6. **Statuses:** `booked`, `seated`, `completed`, `cancelled`, `no_show`. Only `booked` and `seated` block a table. A walk-in is a `seated` reservation starting now.

**Architecture.** The browser talks to route handlers under `src/app/api`. Those handlers validate the request, then call pure rules: `reservations.ts` for booking and seating, `orders.ts` for dishes, `bill.ts` for totals, `payments.ts` for simulated charges and refunds. `store.ts` is the only writer. After a successful write, `GET /api/events` tells open pages to refresh only what changed. The guest books on `/`, manages a booking with reference and phone, and orders at `/t/<reference>`. The host works on `/host`.

**Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind 4, route handlers in `src/app/api`, SQLite through Node's built-in `node:sqlite`. No external services, no extra packages. Node prints one "SQLite is an experimental feature" warning at start; it is harmless.

## Assumptions

Each item below is an assumption, not a stated requirement.

- One restaurant; tables are not combined.
- Open 11:00, last seating 21:00, close 22:30, timezone Asia/Kolkata.
- 90-minute turn, 15-minute slots, bookings up to 30 days ahead.
- 15-minute grace: a party can be seated 15 minutes early, and is marked late (and can be a no-show) 15 minutes after its time.
- A table shows "done" for 10 minutes after a party leaves (reset time).
- Phone is a 10-digit Indian mobile; `+91 98765 43210` and `9876543210` are the same number.
- No login (the host page is open on this machine), no SMS or email.
- The optional deposit is ₹500 and is applied to the food bill. Cancelling or marking a no-show refunds every settled simulated payment on that booking, once. Completing a visit does not refund.
- **Payment is simulated.** Card, UPI, and pay at table never collect a card number and never charge money. The booking page, the table page, and the host floor say so.
- Pay at table is recorded and does not reduce the amount due. A deposit that covers the food marks the bill paid.
- `/t/<reference>` is the table QR target. The reference is enough to order and see the bill. It does not show the phone number.
- A guest can cancel online only while the booking is still `booked` and the start time is still ahead. The host can cancel a booked party, and can mark a no-show after the grace period.

## Features

**Guest (`/`)**
- Date and party size → only times where a fitting table is free for the full turn, grouped into afternoon and evening.
- Confirm with name and phone → booking reference (for example `TF-4K2M`).
- Find or cancel a booking with reference + phone; cancelling frees the time at once.
- Clear messages for past dates, dates beyond 30 days, a party larger than any table, and "that time was just taken" when another guest wins the last table (times reload).
- Double clicks and retries return the original booking instead of a second one.

**Host (`/host`)**
- Visual floor plan by room (Window, Main floor, Private room). Colour is status: green free, blue reserved, terracotta seated, hatched grey done, amber ring late. Filled chairs are guests.
- Click a table to jump to its reservation.
- Today's reservations grouped as Seated now, Upcoming, Finished, with Seat, Complete, Cancel and No-show (each checked against the rules; destructive ones ask to confirm).
- Seat a walk-in: smallest table that stays free for a full turn. When nothing fits, the host is told the next free table and time, for example "Next free: T12 at 18:21".
- Needs attention: late guests, tables to reset, and orders waiting in the kitchen.

**Menu and simulated payment**
- 15 seeded dishes (starters, mains, breads, drinks, dessert) with a price in paise, veg or non-veg, and availability. One dessert is unavailable.
- A guest can pre-order while booking, and can pay the ₹500 deposit by simulated card or UPI. The same booking request cannot create a second order or a second deposit.
- Cancelling a booking, or marking it a no-show, records one simulated refund of the settled amount. A retry does not refund twice.
- At the table, `/t/<reference>` (the QR target) shows the bill, takes more orders, and offers simulated card, UPI, or pay at table. Pay at table is recorded and does not reduce the amount due.
- Totals are computed on the server from the price snapshotted onto each line. The browser never sends a price. Money is integer paise.
- The host floor shows each table's order (Placed, Preparing, Served) and payment (Unpaid, Deposit, Paid). **Preparing** and **Served** move the oldest open order by one step. A retry of the same payment request does not charge again.
- **Payment is simulated.** The booking page, the table page, and the host floor say so. No charge is made.

**Live updates (both pages)**
- `GET /api/events` (Server-Sent Events) pushes a `change` event after every reservation, order, or payment write, when a time boundary passes (seating opens, grace runs out, a turn ends, a done table becomes free), and when another process changes the database (`reset-data`). Events carry only a version and a reason, never guest data.
- The host floor, the guest's found booking (re-checked with reference + phone) and the guest's time list re-fetch on each event. A small **Live** badge shows the connection; if the stream drops it reads **Reconnecting**, polls every 5 s, and returns to Live on its own.
- Only what changed re-renders: unchanged tables and rows keep their objects and are memoised. A booking made in one tab shows on the host floor in another in well under a second (measured 64 ms).

**Every screen** has loading, empty, error and success states, labelled fields, keyboard focus, and works at phone and desktop widths.

**Security basics:** POST routes accept same-origin JSON only (403 / 415), body size is capped (413), guest lookup and cancel need the matching phone, inputs are validated on the server.

## How to run

Needs Node 22.6 or newer. Nothing else.

```bash
npm install
npm run dev            # http://localhost:3000 — demo data is seeded on first load
npm run reset-data     # clear the SQLite data (works while the app runs); re-seeded around the current time on next load
```

Checks:

```bash
npm run lint && npm run build && npm test     # 73 unit tests: availability, orders, payments, refunds, SQLite store, live merge
# Route checks against an isolated server (does not touch data/):
TABLEFLOW_DATA_DIR=$(mktemp -d) npx next start -p 3100 &   # after npm run build
npm run test:api                                           # 17 status, shape, order, and live-update checks
```

## Demo script (2 minutes)

Run `npm run reset-data`, then `npm run dev`, so the demo data is placed around the current time. Payment is simulated on every step that mentions money.

1. **Book, pre-order, deposit (0:00–0:40).** Open `/`. Pick a time that can be seated now (within 15 minutes), enter a name and `98765 43210`, add Butter chicken and Garlic naan, tick the ₹500 deposit, and confirm. The reference appears with food ₹570.00 and ₹70.00 still due.
2. **Host sees it and seats (0:40–1:00).** Open **Host floor**. The table shows **Placed · Deposit** with no typing. Tap **Preparing**, then **Seat**.
3. **Order at the table and pay (1:00–1:25).** Open **Order and pay at the table**, add Masala chai, send it, and pay the rest with UPI. The bill shows due ₹0.00. The floor turns **Paid**. Tap **Served** until the order reads Served, then **Complete**.
4. **Walk-in and no-show (1:25–1:45).** Seat a walk-in for 3. Rohan Das is late → **No-show** → confirm. His table frees up.
5. **Cancel and refund (1:45–2:00).** Book Masala chai with the deposit, then **Find booking** with the reference and phone → **Cancel booking**. The notice says ₹500.00 will be refunded. Payment stays simulated.

## How AI was used

- **Tool:** Cursor agent with Claude Opus (Fable not used). Every prompt is in [`PROMPTS.md`](PROMPTS.md), in order and unedited.
- **Steering:** project rules in `.cursor/rules` (plan first, smallest safe change, tests for every rule, honest check reporting, no secrets). The first prompt asked for the plan only; I reviewed it and changed five design points (derived status, assign at booking, status list, config, safe writes) before any code.
- **Building:** the agent wrote the rules module with its unit tests, the API routes, the route-check script and the UI, one prompt per stage: setup, core flows, edge cases, UI polish, verification.
- **Verifying:** the agent ran lint, build, unit tests and route checks after each stage, and clicked through the app in a browser at phone and desktop widths. That pass found real bugs which were fixed with tests first: a crash with no tables, layout overflow on phones, and phone numbers with `+91` not matching on lookup and cancel.
- **Human role:** problem framing, design decisions, approving the plan, choosing what to cut, and reviewing each report.

## Future scope

- Combine tables for large parties; waitlist with estimated wait; SMS / WhatsApp confirmation and reminders.
- Staff login with roles; audit log of who seated or cancelled.
- Drag-and-drop floor layout editor; multiple rooms per shift and multiple venues.
- Postgres with an exclusion constraint per table and time range, for several app servers sharing one database.
- Reports: no-show rate, table utilisation, average turn time per party size.
