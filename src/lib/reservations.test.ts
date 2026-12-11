import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addWalkIn,
  allowedActions,
  applyHostAction,
  cancelGuestReservation,
  createBooking,
  findSmallestFreeTable,
  floorTable,
  listAvailableSlots,
  lookupGuestReservation,
  nextFreeTable,
  nextTimeChange,
  type BookingInput,
} from "./reservations";
import { zonedTime } from "./time";
import type { StoreData } from "./types";

const DAY = "2026-12-11";
const at = (hm: string) => zonedTime(DAY, hm);
const NOW = at("14:00");

function emptyStore(): StoreData {
  return {
    tables: [
      { id: "a", name: "A2", capacity: 2 },
      { id: "b", name: "B2", capacity: 2 },
      { id: "c", name: "C4", capacity: 4 },
      { id: "d", name: "D6", capacity: 6 },
    ],
    reservations: [],
  };
}

let phoneSeq = 0;
function input(partial: Partial<BookingInput> & { start: string }): BookingInput {
  phoneSeq += 1;
  return {
    guestName: "Asha",
    phone: `98${String(10000000 + phoneSeq).slice(-8)}`,
    partySize: 2,
    ...partial,
  };
}

function book(store: StoreData, partial: Partial<BookingInput> & { start: string }, now = NOW) {
  const result = createBooking(store, input(partial), now);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result;
}

describe("automatic table assignment", () => {
  it("assigns the smallest table that fits the party", () => {
    const two = book(emptyStore(), { start: at("19:00").toISOString(), partySize: 2 });
    assert.equal(two.value.reservation.tableId, "a");
    const three = book(emptyStore(), { start: at("19:00").toISOString(), partySize: 3 });
    assert.equal(three.value.reservation.tableId, "c");
  });

  it("never double-books: fills up, then rejects with a conflict", () => {
    let store = emptyStore();
    const assigned: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const result = book(store, { start: at("19:00").toISOString() });
      assigned.push(result.value.reservation.tableId);
      store = result.store;
    }
    assert.deepEqual(assigned, ["a", "b", "c", "d"]);
    const fifth = createBooking(store, input({ start: at("19:00").toISOString() }), NOW);
    assert.equal(fifth.ok, false);
    assert.equal(!fifth.ok && fifth.code, "conflict");
  });

  it("treats overlapping turn windows as taken and back-to-back as free", () => {
    const first = book(emptyStore(), { start: at("19:00").toISOString() });
    const overlapping = book(first.store, { start: at("20:15").toISOString() });
    assert.equal(overlapping.value.reservation.tableId, "b");
    const backToBack = book(first.store, { start: at("20:30").toISOString() });
    assert.equal(backToBack.value.reservation.tableId, "a");
  });

  it("detects overlap on either side of an existing booking", () => {
    const first = book(emptyStore(), { start: at("19:00").toISOString(), partySize: 6 });
    const endsAtStart = book(first.store, { start: at("17:30").toISOString(), partySize: 6 });
    assert.equal(endsAtStart.value.reservation.tableId, "d");
    const startsBefore = createBooking(first.store, input({ start: at("17:45").toISOString(), partySize: 6 }), NOW);
    assert.equal(!startsBefore.ok && startsBefore.code, "conflict");
    const startsInside = createBooking(first.store, input({ start: at("20:00").toISOString(), partySize: 6 }), NOW);
    assert.equal(!startsInside.ok && startsInside.code, "conflict");
  });

  it("falls back to a larger table when the small ones are taken", () => {
    let store = emptyStore();
    store = book(store, { start: at("19:00").toISOString() }).store;
    store = book(store, { start: at("19:00").toISOString() }).store;
    const third = book(store, { start: at("19:00").toISOString() });
    assert.equal(third.value.reservation.tableId, "c");
  });

  it("ignores cancelled and no-show reservations when assigning", () => {
    const store = emptyStore();
    const base = { partySize: 2, start: at("19:00").toISOString(), end: at("20:30").toISOString(), guestName: "X", phone: "", source: "guest" as const, createdAt: NOW.toISOString() };
    store.reservations = [
      { ...base, id: "r1", reference: "TF-AAAA", tableId: "a", status: "cancelled" },
      { ...base, id: "r2", reference: "TF-BBBB", tableId: "b", status: "no_show" },
    ];
    const table = findSmallestFreeTable(store, 2, at("19:00"), at("20:30"), NOW);
    assert.equal(table?.id, "a");
  });

  it("finds nothing when the party exceeds every table", () => {
    assert.equal(findSmallestFreeTable(emptyStore(), 7, at("19:00"), at("20:30"), NOW), null);
  });
});

describe("booking validation", () => {
  const cases: Array<[string, Partial<BookingInput> & { start: string }]> = [
    ["party larger than any table", { start: at("19:00").toISOString(), partySize: 7 }],
    ["past time", { start: at("13:00").toISOString() }],
    ["before opening", { start: at("10:45").toISOString() }],
    ["after last seating", { start: at("21:15").toISOString() }],
    ["off the slot grid", { start: at("19:07").toISOString() }],
    ["invalid phone", { start: at("19:00").toISOString(), phone: "12345" }],
    ["missing name", { start: at("19:00").toISOString(), guestName: " " }],
  ];
  for (const [label, partial] of cases) {
    it(`rejects ${label}`, () => {
      const result = createBooking(emptyStore(), input(partial), NOW);
      assert.equal(result.ok, false);
      assert.equal(!result.ok && result.code, "invalid");
    });
  }
});

describe("available slots", () => {
  it("lists only future slots that still have a fitting free table", () => {
    const booked = book(emptyStore(), { start: at("19:00").toISOString(), partySize: 6 });
    const result = listAvailableSlots(booked.store, { date: DAY, partySize: 6 }, NOW);
    assert.ok(result.ok);
    const labels = result.ok ? result.value.map((slot) => slot.label) : [];
    assert.equal(labels[0], "14:00");
    assert.ok(labels.includes("17:30"));
    assert.ok(!labels.includes("17:45"));
    assert.ok(!labels.includes("19:00"));
    assert.ok(!labels.includes("20:15"));
    assert.ok(labels.includes("20:30"));
    assert.equal(labels.at(-1), "21:00");
  });

  it("drops a time once every fitting table is taken, but keeps it for other party sizes", () => {
    let store = emptyStore();
    for (const partySize of [4, 6]) {
      store = book(store, { start: at("19:00").toISOString(), partySize }).store;
    }
    const forThree = listAvailableSlots(store, { date: DAY, partySize: 3 }, NOW);
    const forTwo = listAvailableSlots(store, { date: DAY, partySize: 2 }, NOW);
    const labels = (r: typeof forTwo) => (r.ok ? r.value.map((slot) => slot.label) : []);
    assert.ok(!labels(forThree).includes("19:00"));
    assert.ok(labels(forTwo).includes("19:00"));
  });

  it("returns an empty list, not an error, when today's last seating has passed", () => {
    const result = listAvailableSlots(emptyStore(), { date: DAY, partySize: 2 }, at("21:05"));
    assert.deepEqual(result, { ok: true, value: [] });
  });

  it("lists the opening time and last seating on a future day", () => {
    const result = listAvailableSlots(emptyStore(), { date: "2026-12-12", partySize: 2 }, NOW);
    const labels = result.ok ? result.value.map((slot) => slot.label) : [];
    assert.equal(labels[0], "11:00");
    assert.equal(labels.at(-1), "21:00");
    assert.equal(labels.length, 41);
  });

  it("every listed slot can actually be booked", () => {
    let store = emptyStore();
    for (const hm of ["15:00", "18:30", "19:00"]) {
      store = book(store, { start: at(hm).toISOString(), partySize: 4 }).store;
    }
    const result = listAvailableSlots(store, { date: DAY, partySize: 4 }, NOW);
    assert.ok(result.ok && result.value.length > 0);
    for (const slot of result.ok ? result.value : []) {
      assert.ok(createBooking(store, input({ start: slot.start, partySize: 4 }), NOW).ok, slot.label);
    }
  });

  it("rejects past dates and oversized parties", () => {
    const past = listAvailableSlots(emptyStore(), { date: "2026-12-10", partySize: 2 }, NOW);
    assert.equal(past.ok, false);
    const big = listAvailableSlots(emptyStore(), { date: DAY, partySize: 12 }, NOW);
    assert.equal(big.ok, false);
  });
});

describe("duplicate submit guard", () => {
  it("returns the same booking for a repeated client request id", () => {
    const request = input({ start: at("19:00").toISOString(), clientRequestId: "req-1" });
    const first = createBooking(emptyStore(), request, NOW);
    assert.ok(first.ok);
    if (!first.ok) return;
    const second = createBooking(first.store, request, NOW);
    assert.ok(second.ok);
    if (!second.ok) return;
    assert.equal(second.value.duplicate, true);
    assert.equal(second.value.reservation.reference, first.value.reservation.reference);
    assert.equal(second.store.reservations.length, 1);
  });

  it("treats same phone, time and party size as the same booking", () => {
    const request = input({ start: at("19:00").toISOString() });
    const first = createBooking(emptyStore(), request, NOW);
    assert.ok(first.ok);
    if (!first.ok) return;
    const second = createBooking(first.store, { ...request }, NOW);
    assert.ok(second.ok && second.value.duplicate);
  });

  it("a different party size or a cancelled original is a new booking", () => {
    const request = input({ start: at("19:00").toISOString() });
    const first = createBooking(emptyStore(), request, NOW);
    assert.ok(first.ok);
    if (!first.ok) return;
    const bigger = createBooking(first.store, { ...request, partySize: 4 }, NOW);
    assert.ok(bigger.ok && !bigger.value.duplicate);
    const cancelled = applyHostAction(first.store, first.value.reservation.id, "cancel", NOW);
    assert.ok(cancelled.ok);
    if (!cancelled.ok) return;
    const rebooked = createBooking(cancelled.store, { ...request }, NOW);
    assert.ok(rebooked.ok && !rebooked.value.duplicate);
  });
});

describe("host actions", () => {
  it("allows a no-show only after the grace period", () => {
    const booked = book(emptyStore(), { start: at("14:00").toISOString() }, at("13:00"));
    const reservation = booked.value.reservation;
    assert.ok(!allowedActions(reservation, at("14:10")).includes("no_show"));
    assert.ok(allowedActions(reservation, at("14:16")).includes("no_show"));
    const early = applyHostAction(booked.store, reservation.id, "no_show", at("14:10"));
    assert.equal(early.ok, false);
  });

  it("refuses to seat far ahead of the booking", () => {
    const booked = book(emptyStore(), { start: at("19:00").toISOString() });
    const result = applyHostAction(booked.store, booked.value.reservation.id, "seat", NOW);
    assert.equal(result.ok, false);
  });

  it("completing before the booked start still leaves the end after the start", () => {
    const booked = book(emptyStore(), { start: at("14:15").toISOString() });
    const seated = applyHostAction(booked.store, booked.value.reservation.id, "seat", at("14:00"));
    assert.ok(seated.ok);
    if (!seated.ok) return;
    const done = applyHostAction(seated.store, booked.value.reservation.id, "complete", at("14:05"));
    assert.ok(done.ok);
    if (!done.ok) return;
    assert.equal(done.value.status, "completed");
    assert.ok(new Date(done.value.end) > new Date(done.value.start));
  });

  it("seats a late arrival without extending the turn", () => {
    const booked = book(emptyStore(), { start: at("14:00").toISOString() }, at("13:00"));
    const seated = applyHostAction(booked.store, booked.value.reservation.id, "seat", at("14:20"));
    assert.ok(seated.ok);
    if (!seated.ok) return;
    assert.equal(seated.value.status, "seated");
    assert.equal(seated.value.end, booked.value.reservation.end);
  });

  it("cancelling frees the table for a new booking", () => {
    const booked = book(emptyStore(), { start: at("19:00").toISOString(), partySize: 6 });
    const cancelled = applyHostAction(booked.store, booked.value.reservation.id, "cancel", NOW);
    assert.ok(cancelled.ok);
    if (!cancelled.ok) return;
    const again = book(cancelled.store, { start: at("19:00").toISOString(), partySize: 6 });
    assert.equal(again.value.reservation.tableId, "d");
  });

  it("a no-show frees the table for a walk-in", () => {
    const store = emptyStore();
    store.tables = [{ id: "d", name: "D6", capacity: 6 }];
    const booked = book(store, { start: at("14:00").toISOString(), partySize: 6 }, at("13:00"));
    const blocked = addWalkIn(booked.store, { partySize: 6 }, at("14:20"));
    assert.equal(!blocked.ok && blocked.code, "conflict");
    const noShow = applyHostAction(booked.store, booked.value.reservation.id, "no_show", at("14:20"));
    assert.ok(noShow.ok);
    if (!noShow.ok) return;
    const walkIn = addWalkIn(noShow.store, { partySize: 6 }, at("14:20"));
    assert.ok(walkIn.ok && walkIn.value.tableName === "D6");
  });

  it("rejects actions that do not fit the status", () => {
    const booked = book(emptyStore(), { start: at("14:00").toISOString() }, at("13:00"));
    const id = booked.value.reservation.id;
    assert.equal(applyHostAction(booked.store, id, "complete", NOW).ok, false);
    const cancelled = applyHostAction(booked.store, id, "cancel", NOW);
    assert.ok(cancelled.ok);
    if (!cancelled.ok) return;
    assert.equal(applyHostAction(cancelled.store, id, "seat", NOW).ok, false);
    const missing = applyHostAction(booked.store, "nope", "seat", NOW);
    assert.equal(!missing.ok && missing.code, "not_found");
  });

  it("guest lookup matches the phone with or without the +91 prefix", () => {
    const booked = createBooking(emptyStore(), input({ start: at("19:00").toISOString(), phone: "+91 98765 11111" }), NOW);
    assert.ok(booked.ok);
    if (!booked.ok) return;
    const ref = booked.value.reservation.reference;
    assert.ok(lookupGuestReservation(booked.store, ref, "98765 11111", NOW).ok);
    const again = createBooking(booked.store, input({ start: at("19:00").toISOString(), phone: "9876511111" }), NOW);
    assert.ok(again.ok && again.value.duplicate);
  });

  it("guest cancel needs the matching phone", () => {
    const request = input({ start: at("19:00").toISOString() });
    const booked = createBooking(emptyStore(), request, NOW);
    assert.ok(booked.ok);
    if (!booked.ok) return;
    const ref = booked.value.reservation.reference;
    assert.equal(cancelGuestReservation(booked.store, ref, "9000000000", NOW).ok, false);
    const ok = cancelGuestReservation(booked.store, ref.toLowerCase(), request.phone, NOW);
    assert.ok(ok.ok && ok.value.status === "cancelled");
  });
});

describe("walk-ins and the floor", () => {
  it("seats a walk-in now on the smallest free table, skipping one booked soon", () => {
    const booked = book(emptyStore(), { start: at("14:30").toISOString() }, at("13:00"));
    const walkIn = addWalkIn(booked.store, { partySize: 2 }, NOW);
    assert.ok(walkIn.ok);
    if (!walkIn.ok) return;
    assert.equal(walkIn.value.reservation.status, "seated");
    assert.equal(walkIn.value.tableName, "B2");
  });

  it("rejects walk-ins outside service hours", () => {
    const result = addWalkIn(emptyStore(), { partySize: 2 }, at("10:00"));
    assert.equal(result.ok, false);
  });

  it("an overstaying party keeps blocking until completed, then the table shows done", () => {
    const walkIn = addWalkIn(emptyStore(), { partySize: 2 }, NOW);
    assert.ok(walkIn.ok);
    if (!walkIn.ok) return;
    const later = at("16:00");
    const blocked = createBooking(walkIn.store, input({ start: later.toISOString() }), later);
    assert.ok(blocked.ok && blocked.value.reservation.tableId === "b");

    const done = applyHostAction(walkIn.store, walkIn.value.reservation.id, "complete", later);
    assert.ok(done.ok);
    if (!done.ok) return;
    const table = done.store.tables[0];
    assert.equal(floorTable(done.store, table, later).status, "done");
    assert.equal(floorTable(done.store, table, at("16:30")).status, "free");
    const freed = createBooking(done.store, input({ start: later.toISOString() }), later);
    assert.ok(freed.ok && freed.value.reservation.tableId === "a");
  });

  it("rejects a walk-in larger than any table", () => {
    const result = addWalkIn(emptyStore(), { partySize: 7 }, NOW);
    assert.equal(!result.ok && result.code, "invalid");
  });

  it("when full, tells the host the next free table and time", () => {
    let store = emptyStore();
    for (let i = 0; i < 4; i += 1) {
      const walkIn = addWalkIn(store, { partySize: 2 }, at(i === 0 ? "13:30" : "13:45"));
      assert.ok(walkIn.ok);
      if (!walkIn.ok) return;
      store = walkIn.store;
    }
    const full = addWalkIn(store, { partySize: 2 }, NOW);
    assert.equal(!full.ok && full.code, "conflict");
    assert.match(!full.ok ? full.error : "", /Next free: A2 at 15:00\./);

    const next = nextFreeTable(store, 4, NOW);
    assert.deepEqual(next && { table: next.tableName, label: next.label }, { table: "C4", label: "15:15" });
  });

  it("does not offer a table whose seated party has overstayed", () => {
    const walkIn = addWalkIn(emptyStore(), { partySize: 6 }, NOW);
    assert.ok(walkIn.ok);
    if (!walkIn.ok) return;
    const afterEnd = at("16:00");
    assert.equal(nextFreeTable(walkIn.store, 6, afterEnd), null);
  });

  it("skips a gap shorter than a turn when finding the next free time", () => {
    const store = emptyStore();
    store.tables = [{ id: "d", name: "D6", capacity: 6 }];
    const seated = addWalkIn(store, { partySize: 6 }, NOW);
    assert.ok(seated.ok);
    if (!seated.ok) return;
    const later = book(seated.store, { start: at("16:30").toISOString(), partySize: 6 });
    const next = nextFreeTable(later.store, 6, at("14:05"));
    assert.equal(next?.label, "18:00");
  });

  it("returns no next time once nothing frees up before last seating", () => {
    const walkIn = addWalkIn(emptyStore(), { partySize: 6 }, at("20:00"));
    assert.ok(walkIn.ok);
    if (!walkIn.ok) return;
    assert.equal(nextFreeTable(walkIn.store, 6, at("20:05")), null);
    const full = addWalkIn(walkIn.store, { partySize: 6 }, at("20:05"));
    assert.match(!full.ok ? full.error : "", /before last seating/);
  });

  it("derives reserved shortly before a booking and seated after seating", () => {
    const booked = book(emptyStore(), { start: at("14:30").toISOString() }, at("13:00"));
    const table = booked.store.tables[0];
    assert.equal(floorTable(booked.store, table, at("14:00")).status, "free");
    assert.equal(floorTable(booked.store, table, at("14:20")).status, "reserved");
    const seated = applyHostAction(booked.store, booked.value.reservation.id, "seat", at("14:25"));
    assert.ok(seated.ok);
    if (!seated.ok) return;
    assert.equal(floorTable(seated.store, table, at("14:25")).status, "seated");
  });
});

describe("time-based changes", () => {
  it("returns the next grace, start or end boundary of a booking", () => {
    const booked = book(emptyStore(), { start: at("19:00").toISOString() });
    assert.equal(nextTimeChange(booked.store, NOW)?.toISOString(), at("18:45").toISOString());
    assert.equal(nextTimeChange(booked.store, at("18:45"))?.toISOString(), at("19:00").toISOString());
    assert.equal(nextTimeChange(booked.store, at("19:00"))?.toISOString(), at("19:15").toISOString());
    assert.equal(nextTimeChange(booked.store, at("19:15"))?.toISOString(), at("20:30").toISOString());
    assert.equal(nextTimeChange(booked.store, at("20:30")), null);
  });

  it("a done table turns free after the reset time", () => {
    const walkIn = addWalkIn(emptyStore(), { partySize: 2, guestName: "Ravi" }, NOW);
    assert.ok(walkIn.ok);
    if (!walkIn.ok) return;
    const done = applyHostAction(walkIn.store, walkIn.value.reservation.id, "complete", at("14:30"));
    assert.ok(done.ok);
    if (!done.ok) return;
    assert.equal(nextTimeChange(done.store, at("14:30"))?.toISOString(), at("14:40").toISOString());
    assert.equal(floorTable(done.store, done.store.tables[0], at("14:39")).status, "done");
    assert.equal(floorTable(done.store, done.store.tables[0], at("14:40")).status, "free");
  });

  it("cancelled and no-show bookings never schedule a change", () => {
    const booked = book(emptyStore(), { start: at("19:00").toISOString() });
    const cancelled = applyHostAction(booked.store, booked.value.reservation.id, "cancel", NOW);
    assert.ok(cancelled.ok);
    if (!cancelled.ok) return;
    assert.equal(nextTimeChange(cancelled.store, NOW), null);
  });
});
