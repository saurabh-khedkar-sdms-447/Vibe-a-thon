# TableFlow — reservations and seating for Saffron Table

A guest site and a live host floor for one restaurant. Built solo in the Stark Vibe-a-thon (11 Dec 2026) for the problem: *"Design a solution to improve restaurant table reservations and seating management."*

## Problem understanding

A guest needs a time that is actually free for their party for the whole sitting. A host needs one live view of the floor to seat arrivals, fit walk-ins, and free tables after a no-show, without giving a large table to a small party or seating two parties on the same table.

**Users**
- **Guest:** sees the restaurant, books a table, may pre-order and pay a simulated deposit, gets a reference, finds or cancels with the reference and phone, and orders at the table.
- **Host:** signs in, sees today's floor, seats arrivals, advances kitchen status, completes tables, cancels, marks no-shows, and adds walk-ins.
- **Manager:** does the host work, and can also change the menu and issue a refund.

**Must-have flows:** reserve a free table, assign the smallest fitting table, seat, complete, walk-in, no-show, cancel. Hidden cases: double booking, overlapping turns, party larger than any table, walk-in when full, late arrival, grace period, opening hours, last seating, past times, duplicate submits.

## Approach and architecture

1. **Time is the resource.** A booking holds one table from its start through the turn time. Two bookings clash when those ranges overlap on the same table. Availability is computed from reservations and the clock. It is not stored.
2. **Table status is derived** from reservations and the current time: free, reserved, seated, done, or late.
3. **Assign at booking.** The smallest free table that fits the party for the full turn is chosen when the guest confirms.
4. **Rules stay pure.** `src/lib/reservations.ts` decides booking and seating. `src/lib/orders.ts` checks dishes. `src/lib/bill.ts` totals money. `src/lib/payments.ts` records simulated charges and refunds. Each returns success or a coded failure: invalid → 400, not found → 404, conflict → 409. Settings live in `src/lib/config.ts`.
5. **Writes are atomic.** SQLite file `data/tableflow.db` via Node's built-in `node:sqlite`. Each booking or host action reads, checks the rules, and writes inside `BEGIN IMMEDIATE`. A trigger rejects overlapping booked or seated rows on the same table. References and request ids are unique, so a race rolls back and the caller gets 409. Two simultaneous bookings for the last table produce one winner.
6. **Statuses:** `booked`, `seated`, `completed`, `cancelled`, `no_show`. Only `booked` and `seated` block a table. A walk-in is a seated reservation starting now.

The browser calls route handlers under `src/app/api`. Handlers validate the request, then call the pure rules. `src/lib/store.ts` is the only writer. After a write, `GET /api/events` tells open pages to refresh what changed. Pages: `/` landing, `/reserve` booking, `/booking` find or cancel, `/t/<reference>` table order and bill, `/login` staff sign-in, `/host` floor, `/staff/menu` manager menu.

Staff sessions are random tokens. SQLite stores only a SHA-256 of the token. The cookie is httpOnly and SameSite=Lax. `src/proxy.ts` sends a missing cookie on `/host` and `/staff` to `/login`, and returns 401 for `/api/host`. The route helper still rejects an expired session and checks the manager role.

**Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind 4, SQLite through `node:sqlite`. No external service. Node 22.6 or newer. Node prints one experimental SQLite warning at start; it is harmless.

## Assumptions

Each item is an assumption, not a stated requirement.

- One restaurant, named Saffron Table, at 14 Residency Lane, Bengaluru. The address is invented. Tables are not combined.
- Hours are the same every day: open 11:00, last seating 21:00, close 22:30, timezone Asia/Kolkata.
- Turn time is 90 minutes, slots are every 15 minutes, and bookings can be made up to 30 days ahead.
- Grace is 15 minutes: a party can be seated 15 minutes early, and is late (and can be marked no-show) 15 minutes after its time.
- A table shows done for 10 minutes after a party leaves.
- A phone is a 10-digit Indian mobile. `+91 98765 43210` and `9876543210` are the same number.
- **Staff login uses demo credentials**, shown on `/login` and below. They are for this demo only. Host: `host` / `saffron-host`. Manager: `manager` / `saffron-manager`. Sessions last 8 hours. Five wrong passwords for one username lock that username for 15 minutes.
- A host runs the floor. Only a manager can change the menu or issue a refund. A host cancel or no-show frees the table and leaves any refund for a manager. A guest cancel refunds that guest's settled simulated payment.
- No SMS or email.
- The optional deposit is ₹500 and is applied to the food bill. Cancelling or marking a no-show refunds settled simulated payments once. Completing a visit does not refund.
- **Payment is simulated.** Card, UPI, and pay at table never ask for a card number and never charge money. The booking page, the table page, and the host floor say so.
- Pay at table is recorded and does not reduce the amount due. A deposit that covers the food marks the bill paid.
- `/t/<reference>` is the table QR target. The reference is enough to order and see the bill. It does not show the phone number.
- A guest can cancel online only while the booking is still booked and the start time is still ahead.

## Features

**Landing (`/`)** — hero with Reserve a table, today's hours, the seeded menu with veg and non-veg marks, about and location, and a footer.

**Guest (`/reserve`, `/booking`)** — date and party size, then only times where a fitting table is free for the full turn. Confirm with name and phone to get a reference. Find or cancel with reference and phone. Messages cover a party larger than any table, a past time, and a time another guest just took. A double submit returns the original booking.

**Staff sign-in (`/login`)** — username and password. `/host` redirects to `/login` when signed out. Host APIs return 401 without a valid session. Logout clears the session.

**Host (`/host`)** — floor plan by room. Colour is status: green free, blue reserved, terracotta seated, hatched grey done, amber ring late. Today's reservations are grouped as seated, upcoming, and finished, with Seat, Complete, Cancel, and No-show. Walk-in takes the smallest table that stays free for a full turn, or says when the next table frees. Needs attention lists late guests, tables to reset, and orders waiting.

**Menu and simulated payment** — 15 seeded dishes with price, veg or non-veg, and availability. A guest can pre-order and pay the ₹500 deposit by simulated card or UPI. At the table, the guest can order more and pay by simulated card, UPI, or pay at table. Totals are computed on the server from prices snapshotted onto each line. Money is integer paise. The same payment request cannot charge twice. The host sees order status (placed, preparing, served) and payment status (unpaid, deposit, paid).

**Live updates** — the host floor, a found booking, and the time list refresh when a reservation, order, or payment changes, and when a time boundary passes. A Live badge shows the connection. If the stream drops, the page polls every 5 seconds and reconnects.

**Screens** have loading, empty, error, and success states, labelled fields, and keyboard focus, at phone and desktop widths.

**Security:** POST routes accept same-origin JSON only, body size is capped, guest lookup and cancel need the matching phone, and host routes require a staff session. Passwords are hashed with scrypt.

## How to run

Needs Node 22.6 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Demo data is seeded on the first load.

```bash
npm run reset-data
```

This clears reservations, orders, payments, and sessions. The next page load seeds the floor again around the current time. The menu and staff accounts stay.

## Demo credentials

These are demo credentials for the staff login. They are not production secrets.

| Role | Username | Password |
| --- | --- | --- |
| Host | `host` | `saffron-host` |
| Manager | `manager` | `saffron-manager` |

## Demo script (3 minutes)

Run `npm run reset-data`, then open http://localhost:3000. Payment is simulated on every step that mentions money.

1. **Landing (0:00–0:20).** Open `/`. Check today's hours and the menu, then press **Reserve a table**.
2. **Book, pre-order, deposit (0:20–0:55).** Pick a time that can be seated now (within 15 minutes). Enter a name and `98765 43210`. Add Butter chicken and Garlic naan. Tick the ₹500 deposit and confirm. The reference shows food ₹570.00 and ₹70.00 still due.
3. **Host sees it and seats (0:55–1:25).** Open **Host** and sign in as `host` / `saffron-host`. The new booking is already on the floor. The table shows Placed and Deposit. Tap **Preparing**, then **Seat**.
4. **Order at the table and pay (1:25–2:05).** Open **Order and pay at the table**, add Masala chai, send it, and pay the rest with UPI. Due becomes ₹0.00. On the floor, tap **Served** until the order reads Served, then **Complete**.
5. **Walk-in and no-show (2:05–2:30).** Seat a walk-in for 3. If Rohan Das is late, mark **No-show** and confirm. The table frees.
6. **Cancel and refund (2:30–3:00).** Book Masala chai with the deposit. Open **My booking**, find it with the reference and phone, and cancel. The notice says ₹500.00 will be refunded. Payment stays simulated.

## How AI was used

- **Tool:** Cursor agent with Claude Opus. Fable was not used. Every prompt is in [`PROMPTS.md`](PROMPTS.md), in order.
- **Steering:** the first prompt asked for the plan only. The plan was reviewed and five design points were changed before any code: derived table status, assign the table at booking, the status list, restaurant config, and safe writes.
- **Building:** the agent wrote the rules, tests, API routes, and screens one stage at a time: setup, booking and floor, edge cases, visual floor, SQLite, live updates, menu and simulated payment, landing page, and staff login.
- **Verifying:** lint, build, unit tests, and route checks ran after each stage. Browser passes at phone and desktop widths found real bugs, including phone numbers with `+91` not matching on lookup, a seat action rejected as an overlap with itself, and a cancel dialog that nested a paragraph inside a paragraph.
- **Human role:** problem framing, design decisions, plan approval, and review of each report.

## Future scope

- Combine tables for large parties, and a waitlist with an estimated wait.
- SMS or WhatsApp confirmation and reminders.
- An audit log of who seated, cancelled, or refunded.
- A floor layout editor, more than one room plan, and more than one venue.
- Postgres with an exclusion constraint per table and time range, for several app servers sharing one database.
- Reports: no-show rate, table use, and average turn time by party size.
- A real payment provider. This build only simulates payment.

## Checks

```bash
npm run lint && npm run build && npm test
```

Route checks use an isolated data directory and do not touch `data/`:

```bash
TABLEFLOW_DATA_DIR=$(mktemp -d) npx next start -p 3100
```

In another terminal, from the project folder:

```bash
npm run test:api
```
