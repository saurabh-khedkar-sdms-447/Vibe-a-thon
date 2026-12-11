# Prompts used

Log every prompt actually sent during the event, in order. Paste the exact text.

## Template

### N. Step name
- Time:
- Prompt:

```
(exact prompt text)
```

### 1. Problem understanding and approach
- Time: 2026-12-11 ~16:29 IST
- Prompt:

```
Problem: "Design a solution to improve restaurant table reservations and seating management." Don't code. In README.md, in under 20 lines: core problem, users (guest, host/staff), must-haves, hidden edge cases (double booking, overlapping slots, party size vs table capacity, walk-ins, no-shows, late arrivals, turn time, opening hours, past times), assumptions (mark each as an assumption, invent no extra requirements), data model, stack, build order, and what to cut first. Wait for my OK.
```

### 2. Plan approval and project setup
- Time: 2026-12-11 ~16:32 IST
- Prompt:

```
Plan approved with changes: (1) derive table status from reservations + now, don't store it; (2) assign tableId at booking (smallest fitting free table), required for booked/seated; (3) statuses: booked, seated, completed, cancelled, no_show; only booked and seated block a table; walk-in = seated reservation starting now; (4) add config for opening hours, last seating, turn time, grace period, timezone Asia/Kolkata; booking reference code; phone validation; duplicate-submit guard; (5) JSON store with serialized atomic writes. Update README.md to match, then continue with project setup: seed ~12 tables of mixed capacity and sample reservations, design tokens, shared components, app shell with Guest and Host navigation. Run build and lint. Done when the shell renders with seed data.
On the existing Next.js scaffold: add simple local persistence that runs with one command (no external services), seed realistic data (a restaurant with ~12 tables of mixed capacity, sample reservations), and build the design system: tokens (one accent colour, neutrals), type scale, shared Button/Input/Modal/Badge/Table components, and an app shell with navigation for the guest booking page and the staff dashboard. Run build and lint.
```

### 3. End-to-end booking, staff dashboard, auto table assignment
- Time: 2026-12-11 ~16:36 IST
- Prompt:

```
Implement end to end: (1) guest booking flow: date, time, party size, show only truly available slots, confirm, get a reference. (2) Staff dashboard: today's reservations, a live floor view of tables with status (free, reserved, seated, done), and actions: seat, complete, cancel, no-show, add walk-in. (3) Automatic table assignment: smallest suitable free table, no double booking. Keep the logic in one tested module. After each part, run it and give me the exact steps to test it.
```

### 4. Edge cases, screen states, availability and assignment tests
- Time: 2026-12-11 ~16:48 IST
- Prompt:

```
Add and test: overlap and conflict checks, party larger than any table, opening hours and past times, duplicate submissions, cancel and no-show freeing the table, walk-in when full (show the next free time), and loading, empty, error and success states on every screen. Add unit tests for the availability and assignment logic. List what you handled.
```

### 5. Premium UI pass and visual floor plan
- Time: 2026-12-11 ~16:52 IST
- Prompt:

```
Make it premium and production-grade: clear hierarchy, consistent spacing and type, purposeful colour for table status, restrained radius, a visual floor plan that is easy to read at a glance, meaningful icons only, smooth transitions, responsive desktop and mobile, accessible (labels, focus, contrast). No generic card grids. Open the running app, check each screen at desktop and mobile widths, fix weak or inconsistent layouts, and report what you changed.
```

### 6. End-to-end verification and clean start
- Time: 2026-12-11 ~17:05 IST
- Prompt:

```
Click through every flow end to end, including the edge cases. Fix bugs, then run build, lint and tests, and verify a clean start (fresh install, one command to run). Report what was verified.
```

### 7. Final README, demo script, prompt log, commit and push
- Time: 2026-12-11 ~17:13 IST
- Prompt:

```
Finalise README.md: problem understanding, approach, assumptions, features, how to run, how AI was used, future scope. Add a 2-minute demo script (guest books, staff seats, walk-in, no-show). Make sure PROMPTS.md has every prompt used. Commit and push.
```

### 8. Move storage to SQLite with transactions
- Time: 2026-12-11 ~17:16 IST
- Prompt:

```
Replace data/store.json with SQLite (use Node's built-in node:sqlite or better-sqlite3, one dependency at most). Keep all rules in src/lib/reservations.ts and keep the public function signatures. Make booking and seating atomic with transactions plus a unique-conflict check, so two simultaneous bookings for the last table give one win and the rest 409. Add migration and seed on first run, and update reset-data. Run lint, build and all existing tests; they must still pass. Done when tests pass and the app behaves the same.
```

- Follow-up (plan approval): selected "Yes, build it as planned (Recommended)" — node:sqlite, same readStore()/transact(), transaction + overlap trigger + unique indexes, import old store.json if present, otherwise seed.

### 9. Live updates over SSE
- Time: 2026-12-11 ~17:23 IST
- Prompt:

```
Add live updates: an SSE endpoint that broadcasts on every reservation or order change. The host floor and the guest booking-status page subscribe, fall back to 5s polling if SSE drops, reconnect automatically, and show a small "Live" indicator. Time-based changes (grace expiry, done to free) also update without a refresh. Don't re-render the whole page; update only what changed. Done when a booking made in one browser tab appears on the host floor in another within 1 second.
```

- Follow-up (plan approval): selected "Yes, and also refresh the guest's time-slot list live" — reservation changes only (no orders exist), guest status = the "Find booking" card, single server process.

### 10. Live updates over SSE (repeated)
- Time: 2026-12-11 ~17:30 IST
- Prompt:

```
Add live updates: an SSE endpoint that broadcasts on every reservation or order change. The host floor and the guest booking-status page subscribe, fall back to 5s polling if SSE drops, reconnect automatically, and show a small "Live" indicator. Time-based changes (grace expiry, done to free) also update without a refresh. Don't re-render the whole page; update only what changed. Done when a booking made in one browser tab appears on the host floor in another within 1 second.
```

### 11. Menu, orders, and simulated payments
- Time: 2026-12-11 ~17:35 IST
- Prompt:

```
Add a menu (about 15 seeded items with categories, prices, veg/non-veg, availability) and orders. Flow: (1) guest can optionally pre-order during booking; (2) a guest at the table opens /t/<reference> (the QR target) to order more and see the bill; (3) simulated online checkout (card, UPI, pay at table) in src/lib/payments.ts, with a deposit option at booking; (4) the host sees each table's order status (placed, preparing, served) and payment status (unpaid, deposit, paid) on the floor, with one-tap status changes. Orders and payments are idempotent (no double charge on retry), totals computed server-side only, and the money uses integer paise. State clearly in the UI and README that payment is simulated. Add tests for totals, idempotency and invalid orders. Done when a guest can book, pre-order, pay and be seated, and the host sees it all without typing anything.
```

### 12. Full journey check, README, commit and push
- Time: 2026-12-11 ~17:48 IST
- Prompt:

```
Run lint, build and all tests, and click through the whole journey: book, pre-order, pay deposit, seat, order at table, pay, complete, plus conflict, walk-in, no-show and cancel/refund. Fix bugs. Update README.md (new assumptions, architecture, simulated payment note, demo script) and make sure PROMPTS.md has every prompt. Commit and push.
```

### 13. Public landing page
- Time: 2026-12-11 ~17:52 IST
- Prompt:

```
Build a public landing page at / for the restaurant (invent a name and keep it consistent): hero with a clear "Reserve a table" action, today's opening hours, a menu section from the seeded menu (categories, veg/non-veg marks, prices), a short about/location section, and a footer. Move the guest booking flow to /reserve and the "find my booking" flow to /booking. Use the existing design system; it must be responsive and fast, with a sticky header and no generic template look. Done when I've seen the page rendered at desktop and mobile widths and the Reserve button leads into the booking flow.
```

### 14. Staff authentication
- Time: 2026-12-11 ~17:55 IST
- Prompt:

```
Add staff authentication: /login with a username and password, passwords hashed with node:crypto scrypt, an httpOnly sameSite session cookie stored in SQLite with expiry, logout, and a seeded host and manager account (show demo credentials on the login page and in README). Protect /host and every host API route in one middleware or helper, so there are no unprotected writes. Return 401 for API calls and redirect pages to /login with a return path. Manager-only: menu management and refunds. Rate-limit login attempts. Guest routes stay public, but cancelling a booking needs the reference plus the matching phone. Add tests for the protected routes, wrong password, expired session and role checks. Done when the host page is unreachable without logging in, and the tests pass.
```

### 15. Final pass, submission, commit and push
- Time: 2026-12-11 ~17:59 IST
- Prompt:

```
Final pass. Do not add features. Verify the app end to end, fix every problem you find, and make it submission-ready.

1. Run lint, build and all tests, plus the API checks against an isolated data directory. Fix every failure.
2. Open the running app and walk the full journey with real clicks: landing page, reserve, pre-order, pay (simulated), staff login, floor view, seat, table order, complete, then walk-in, no-show, cancel and refund. Confirm a booking in one tab appears live in another. Confirm /host and the host APIs reject requests without a login.
3. Try to break it: double-submit, two simultaneous bookings for the last table, an oversized party, a past time, a wrong phone on cancel, a payment retry, an expired session. Fix anything that crashes, double-books or double-charges.
4. Check every screen at phone and desktop widths. Fix weak layouts, inconsistent spacing or colour, missing loading, empty, error and success states, and anything that looks unfinished. Remove dead links, console errors and leftover placeholders.
5. Check a clean start: delete node_modules, the build output and the database, then run npm install, the single run command and the seed. The app must work from scratch.
6. Update README.md: problem understanding, approach and architecture, all assumptions (state clearly that payment is simulated and the staff login is demo credentials), features, how to run, demo credentials, a 3-minute demo script, how AI was used, and future scope.
7. Make sure PROMPTS.md contains every prompt I used, in order. Make sure .gitignore covers node_modules, .next and local data files, and that no secrets or company or client code are in the repo.
8. Commit with a clear message and push to origin. Report what was verified, what was fixed, and anything known to be incomplete.

Done when: build, lint and tests pass, the full journey works from a clean start, every screen has been visually checked, and the push has succeeded.
```


