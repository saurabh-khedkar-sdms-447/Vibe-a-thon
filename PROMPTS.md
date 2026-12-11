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
