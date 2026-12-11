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
4. **One rules module.** All rules live in `src/lib/reservations.ts` as pure functions returning `ok` or a coded failure (`invalid` → 400, `not_found` → 404, `conflict` → 409). Routes and screens only call it. All settings live in `src/lib/config.ts`.
5. **Safe writes.** A JSON file store with serialized read-check-write and atomic file replace, so simultaneous bookings for the last table give exactly one winner.
6. **Statuses:** `booked`, `seated`, `completed`, `cancelled`, `no_show`. Only `booked` and `seated` block a table. A walk-in is a `seated` reservation starting now.

**Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind 4, route handlers in `src/app/api`. No database, no external services, no extra packages.

## Assumptions

Each item below is an assumption, not a stated requirement.

- One restaurant; tables are not combined.
- Open 11:00, last seating 21:00, close 22:30, timezone Asia/Kolkata.
- 90-minute turn, 15-minute slots, bookings up to 30 days ahead.
- 15-minute grace: a party can be seated 15 minutes early, and is marked late (and can be a no-show) 15 minutes after its time.
- A table shows "done" for 10 minutes after a party leaves (reset time).
- Phone is a 10-digit Indian mobile; `+91 98765 43210` and `9876543210` are the same number.
- No login (the host page is open on this machine), no payments, no SMS or email.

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
- Needs attention: late guests and tables to reset.

**Every screen** has loading, empty, error and success states, labelled fields, keyboard focus, and works at phone and desktop widths.

**Security basics:** POST routes accept same-origin JSON only (403 / 415), body size is capped (413), guest lookup and cancel need the matching phone, inputs are validated on the server.

## How to run

Needs Node 22.6 or newer. Nothing else.

```bash
npm install
npm run dev            # http://localhost:3000 — demo data is seeded on first load
npm run reset-data     # wipe data/store.json; re-seeded around the current time on next load
```

Checks:

```bash
npm run lint && npm run build && npm test     # 43 unit tests for availability, assignment and rules
# Route checks against an isolated server (does not touch data/):
TABLEFLOW_DATA_DIR=$(mktemp -d) npx next start -p 3100 &   # after npm run build
npm run test:api                                           # 15 status + shape checks
```

## Demo script (2 minutes)

Run `npm run reset-data`, then `npm run dev`, so the demo data is placed around the current time.

1. **Guest books (0:00–0:40).** Open `/`. Today and 2 guests are selected; only free times show. Switch to 10 guests: far fewer times (only T12 seats 10). Back to 2, pick the first time, enter a name and `98765 43210`, press **Confirm booking**. A reference like `TF-AB12` appears.
2. **Host sees it (0:40–0:55).** Open **Host floor**. The new booking is under Upcoming on the smallest free 2-seat table. Point at the floor plan: colours are status, filled chairs are guests.
3. **Staff seats a guest (0:55–1:10).** Sana Qureshi is due in a few minutes → **Seat**. T2 turns terracotta, "until HH:MM" shows when it frees up.
4. **Walk-in (1:10–1:35).** In *Seat a walk-in*, choose 3 guests → **Seat walk-in**. It lands on a free 4-seat table (smallest fit). Choose 10 and seat it twice: the first gets T12, the second explains when the next table for 10 frees up, or that none frees up before last seating.
5. **No-show (1:35–1:50).** Rohan Das is marked late under *Needs attention* → **No-show** → confirm. T7 turns green and can be booked again.
6. **Guest cancels (1:50–2:00).** Back on `/`, enter the reference and the phone without spaces → **Find booking** → **Cancel booking** → confirm. The time is bookable again.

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
- Real database (SQLite or Postgres) with a unique constraint per table and time range.
- Reports: no-show rate, table utilisation, average turn time per party size.
