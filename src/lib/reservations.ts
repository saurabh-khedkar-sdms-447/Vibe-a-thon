import { billFor, commerceLabel, nextKitchenOrder, orderProgress } from "./bill";
import { refundSettled } from "./payments";
import { RESTAURANT_CONFIG as CFG } from "./config";
import { isValidPhone, normalizePhone } from "./phone";
import { createReference } from "./reference";
import {
  addDaysToKey,
  addMinutes,
  dateKey,
  formatZoned,
  formatZonedDate,
  formatZonedTime,
  isDateKey,
  rangesOverlap,
  zonedTime,
} from "./time";
import type {
  DerivedTableStatus,
  OrderStatus,
  PaymentStanding,
  Reservation,
  ReservationStatus,
  StoreData,
  TableRecord,
} from "./types";

export type ErrorCode = "invalid" | "not_found" | "conflict";
export type Failure = { ok: false; code: ErrorCode; error: string };
export type Check<T> = { ok: true; value: T } | Failure;
export type Outcome<T> = { ok: true; value: T; store: StoreData } | Failure;

export type HostAction = "seat" | "complete" | "cancel" | "no_show";
export const HOST_ACTIONS: readonly HostAction[] = [
  "seat",
  "complete",
  "cancel",
  "no_show",
];

const MINUTE_MS = 60_000;
const GRACE_MS = CFG.gracePeriodMinutes * MINUTE_MS;
const MAX_NAME = 80;

function fail(code: ErrorCode, error: string): Failure {
  return { ok: false, code, error };
}

const byStart = (a: Reservation, b: Reservation) =>
  new Date(a.start).getTime() - new Date(b.start).getTime();

// ---------- Blocking and table assignment ----------

export function isBlocking(reservation: Reservation): boolean {
  return reservation.status === "booked" || reservation.status === "seated";
}

/** Time a reservation actually holds its table: early seating extends the start, an overstaying party holds it until completed. */
function occupancy(reservation: Reservation, now: Date): { start: Date; end: Date } {
  let start = new Date(reservation.start);
  if (reservation.seatedAt && new Date(reservation.seatedAt) < start) {
    start = new Date(reservation.seatedAt);
  }
  let end = new Date(reservation.end);
  if (reservation.status === "seated" && end <= now) {
    end = addMinutes(now, 1);
  }
  return { start, end };
}

export function tableIsFree(
  reservations: Reservation[],
  tableId: string,
  start: Date,
  end: Date,
  now: Date,
  ignoreId?: string,
): boolean {
  return !reservations.some((reservation) => {
    if (
      reservation.tableId !== tableId ||
      reservation.id === ignoreId ||
      !isBlocking(reservation)
    ) {
      return false;
    }
    const held = occupancy(reservation, now);
    return rangesOverlap(start, end, held.start, held.end);
  });
}

export function findSmallestFreeTable(
  store: StoreData,
  partySize: number,
  start: Date,
  end: Date,
  now: Date,
): TableRecord | null {
  return (
    [...store.tables]
      .filter((table) => table.capacity >= partySize)
      .sort(
        (a, b) =>
          a.capacity - b.capacity ||
          a.name.localeCompare(b.name, undefined, { numeric: true }),
      )
      .find((table) =>
        tableIsFree(store.reservations, table.id, start, end, now),
      ) ?? null
  );
}

export function maxPartySize(store: StoreData): number {
  return Math.max(0, ...store.tables.map((table) => table.capacity));
}

export function turnEnd(start: Date): Date {
  return addMinutes(start, CFG.turnTimeMinutes);
}

// ---------- Validation ----------

function serviceHours(key: string) {
  return {
    open: zonedTime(key, CFG.openTime),
    lastSeating: zonedTime(key, CFG.lastSeatingTime),
  };
}

export function bookingDateRange(now: Date): { min: string; max: string } {
  const today = dateKey(now);
  return { min: today, max: addDaysToKey(today, CFG.bookingHorizonDays) };
}

function validateDate(key: string, now: Date): string | null {
  if (!isDateKey(key)) {
    return "Choose a valid date.";
  }
  const { min, max } = bookingDateRange(now);
  if (key < min) {
    return "That date is in the past.";
  }
  if (key > max) {
    return `Bookings open up to ${CFG.bookingHorizonDays} days ahead.`;
  }
  return null;
}

function validatePartySize(store: StoreData, partySize: number): string | null {
  const max = maxPartySize(store);
  if (!Number.isInteger(partySize) || partySize < 1) {
    return "Party size must be a whole number of at least 1.";
  }
  if (partySize > max) {
    return `No single table seats ${partySize}. The largest table seats ${max}.`;
  }
  return null;
}

function validateStart(start: Date, now: Date): string | null {
  if (Number.isNaN(start.getTime())) {
    return "Choose a valid time.";
  }
  if (start.getTime() < now.getTime()) {
    return "That time has already passed.";
  }
  const dateError = validateDate(dateKey(start), now);
  if (dateError) {
    return dateError;
  }
  const { open, lastSeating } = serviceHours(dateKey(start));
  if (start < open) {
    return `We open at ${CFG.openTime}.`;
  }
  if (start > lastSeating) {
    return `Last seating is at ${CFG.lastSeatingTime}.`;
  }
  const sinceOpen = start.getTime() - open.getTime();
  if (sinceOpen % (CFG.slotIntervalMinutes * MINUTE_MS) !== 0) {
    return "Pick one of the listed times.";
  }
  return null;
}

function validateName(name: string, required: boolean): string | null {
  if (!required && name.length === 0) {
    return null;
  }
  if (name.length < 2 || name.length > MAX_NAME) {
    return `Enter a name between 2 and ${MAX_NAME} characters.`;
  }
  return null;
}

// ---------- Guest: slots and booking ----------

export type Slot = { start: string; label: string };

export function listAvailableSlots(
  store: StoreData,
  input: { date: string; partySize: number },
  now: Date,
): Check<Slot[]> {
  const error =
    validateDate(input.date, now) ?? validatePartySize(store, input.partySize);
  if (error) {
    return fail("invalid", error);
  }
  const { open, lastSeating } = serviceHours(input.date);
  const slots: Slot[] = [];
  for (
    let start = open;
    start <= lastSeating;
    start = addMinutes(start, CFG.slotIntervalMinutes)
  ) {
    if (start < now) {
      continue;
    }
    if (findSmallestFreeTable(store, input.partySize, start, turnEnd(start), now)) {
      slots.push({ start: start.toISOString(), label: formatZonedTime(start.toISOString()) });
    }
  }
  return { ok: true, value: slots };
}

export type BookingInput = {
  guestName: string;
  phone: string;
  partySize: number;
  start: string;
  clientRequestId?: string;
};

export type GuestReservation = {
  reference: string;
  guestName: string;
  partySize: number;
  whenLabel: string;
  status: ReservationStatus;
  canCancel: boolean;
  /** Present on a cancel response. Simulated refund of settled paise. */
  refundedPaise?: number;
};

export function toGuestView(reservation: Reservation, now: Date): GuestReservation {
  return {
    reference: reservation.reference,
    guestName: reservation.guestName,
    partySize: reservation.partySize,
    whenLabel: formatZoned(reservation.start),
    status: reservation.status,
    canCancel: reservation.status === "booked" && new Date(reservation.start) > now,
  };
}

function newReservation(
  store: StoreData,
  fields: Omit<Reservation, "id" | "reference" | "createdAt">,
  now: Date,
): Reservation {
  return {
    id: `res-${globalThis.crypto.randomUUID()}`,
    reference: createReference(store.reservations.map((r) => r.reference)),
    createdAt: now.toISOString(),
    ...fields,
  };
}

export function createBooking(
  store: StoreData,
  input: BookingInput,
  now: Date,
): Outcome<{ reservation: Reservation; duplicate: boolean }> {
  const requestId = input.clientRequestId?.trim().slice(0, 100) || undefined;
  if (requestId) {
    const existing = store.reservations.find((r) => r.clientRequestId === requestId);
    if (existing) {
      return { ok: true, store, value: { reservation: existing, duplicate: true } };
    }
  }

  const guestName = input.guestName.trim();
  const phone = normalizePhone(input.phone);
  const start = new Date(input.start);
  const error =
    validateName(guestName, true) ??
    (isValidPhone(phone) ? null : "Enter a valid 10-digit mobile number.") ??
    validatePartySize(store, input.partySize) ??
    validateStart(start, now);
  if (error) {
    return fail("invalid", error);
  }

  const duplicate = store.reservations.find(
    (r) =>
      isBlocking(r) &&
      normalizePhone(r.phone) === phone &&
      r.partySize === input.partySize &&
      r.start === start.toISOString(),
  );
  if (duplicate) {
    return { ok: true, store, value: { reservation: duplicate, duplicate: true } };
  }

  const end = turnEnd(start);
  const table = findSmallestFreeTable(store, input.partySize, start, end, now);
  if (!table) {
    return fail("conflict", "That time was just taken. Pick another time.");
  }

  const reservation = newReservation(
    store,
    {
      tableId: table.id,
      partySize: input.partySize,
      start: start.toISOString(),
      end: end.toISOString(),
      status: "booked",
      guestName,
      phone,
      source: "guest",
      clientRequestId: requestId,
    },
    now,
  );
  return {
    ok: true,
    value: { reservation, duplicate: false },
    store: { ...store, reservations: [...store.reservations, reservation] },
  };
}

function findGuestReservation(
  store: StoreData,
  reference: string,
  phone: string,
): Reservation | undefined {
  const ref = reference.trim().toUpperCase();
  const normalized = normalizePhone(phone);
  return store.reservations.find(
    (r) => r.reference === ref && r.phone !== "" && normalizePhone(r.phone) === normalized,
  );
}

export function lookupGuestReservation(
  store: StoreData,
  reference: string,
  phone: string,
  now: Date,
): Check<GuestReservation> {
  const reservation = findGuestReservation(store, reference, phone);
  if (!reservation) {
    return fail("not_found", "No booking matches that reference and phone number.");
  }
  return { ok: true, value: toGuestView(reservation, now) };
}

export function cancelGuestReservation(
  store: StoreData,
  reference: string,
  phone: string,
  now: Date,
): Outcome<GuestReservation> {
  const reservation = findGuestReservation(store, reference, phone);
  if (!reservation) {
    return fail("not_found", "No booking matches that reference and phone number.");
  }
  if (!toGuestView(reservation, now).canCancel) {
    return fail("conflict", "This booking can no longer be cancelled online.");
  }
  const updated: Reservation = { ...reservation, status: "cancelled" };
  const refunded = refundSettled(replace(store, updated), reservation.id, now);
  return {
    ok: true,
    value: { ...toGuestView(updated, now), refundedPaise: refunded.refundedPaise },
    store: refunded.store,
  };
}

// ---------- Host: actions and walk-ins ----------

function replace(store: StoreData, updated: Reservation): StoreData {
  return {
    ...store,
    reservations: store.reservations.map((r) => (r.id === updated.id ? updated : r)),
  };
}

export function isLate(reservation: Reservation, now: Date): boolean {
  return (
    reservation.status === "booked" &&
    now.getTime() > new Date(reservation.start).getTime() + GRACE_MS
  );
}

export function allowedActions(reservation: Reservation, now: Date): HostAction[] {
  if (reservation.status === "seated") {
    return ["complete"];
  }
  if (reservation.status !== "booked") {
    return [];
  }
  const start = new Date(reservation.start).getTime();
  const end = new Date(reservation.end).getTime();
  const actions: HostAction[] = [];
  if (now.getTime() >= start - GRACE_MS && now.getTime() < end) {
    actions.push("seat");
  }
  actions.push("cancel");
  if (isLate(reservation, now)) {
    actions.push("no_show");
  }
  return actions;
}

function explainBlockedAction(
  reservation: Reservation,
  action: HostAction,
  now: Date,
): string {
  const start = new Date(reservation.start);
  if (action === "seat" && reservation.status === "booked") {
    if (now < start) {
      return `Too early to seat. Seating opens ${CFG.gracePeriodMinutes} minutes before ${formatZonedTime(reservation.start)}.`;
    }
    return "This booking's time has ended. Mark it as a no-show instead.";
  }
  if (action === "no_show" && reservation.status === "booked") {
    const allowedAt = new Date(start.getTime() + GRACE_MS).toISOString();
    return `Wait until ${formatZonedTime(allowedAt)} (${CFG.gracePeriodMinutes} minutes after the booking) before marking a no-show.`;
  }
  return `A ${reservation.status.replace("_", "-")} reservation cannot be changed that way.`;
}

export function applyHostAction(
  store: StoreData,
  reservationId: string,
  action: HostAction,
  now: Date,
  options?: { refund?: boolean },
): Outcome<Reservation & { refundedPaise?: number }> {
  const reservation = store.reservations.find((r) => r.id === reservationId);
  if (!reservation) {
    return fail("not_found", "That reservation no longer exists.");
  }
  if (!allowedActions(reservation, now).includes(action)) {
    return fail("conflict", explainBlockedAction(reservation, action, now));
  }

  let updated: Reservation;
  switch (action) {
    case "seat": {
      const seatStart = now < new Date(reservation.start) ? now : new Date(reservation.start);
      const free = tableIsFree(
        store.reservations,
        reservation.tableId,
        seatStart,
        new Date(reservation.end),
        now,
        reservation.id,
      );
      if (!free) {
        const table = store.tables.find((t) => t.id === reservation.tableId);
        return fail(
          "conflict",
          `${table?.name ?? "The table"} is still occupied. Complete the previous party first.`,
        );
      }
      updated = { ...reservation, status: "seated", seatedAt: now.toISOString() };
      break;
    }
    case "complete": {
      const end = new Date(reservation.end);
      const start = new Date(reservation.start);
      const finished = now < end ? now : end;
      // Completing during the early-seating window can be before the booked start.
      // The stored end must stay after the start, or the database rejects the row.
      const safeEnd = finished.getTime() > start.getTime() ? finished : new Date(start.getTime() + 1000);
      updated = {
        ...reservation,
        status: "completed",
        completedAt: now.toISOString(),
        end: safeEnd.toISOString(),
      };
      break;
    }
    case "cancel":
      updated = { ...reservation, status: "cancelled" };
      break;
    case "no_show":
      updated = { ...reservation, status: "no_show" };
      break;
  }
  if (action === "cancel" || action === "no_show") {
    if (options?.refund === false) {
      return { ok: true, value: { ...updated, refundedPaise: 0 }, store: replace(store, updated) };
    }
    const refunded = refundSettled(replace(store, updated), reservation.id, now);
    return { ok: true, value: { ...updated, refundedPaise: refunded.refundedPaise }, store: refunded.store };
  }
  return { ok: true, value: updated, store: replace(store, updated) };
}

export type NextFree = { start: string; label: string; tableName: string };

/**
 * Earliest time today, from now until last seating, when a table that fits the party is free for a full turn.
 * A seated party past its end has no known leave time, so its table is never offered.
 */
export function nextFreeTable(store: StoreData, partySize: number, now: Date): NextFree | null {
  const { lastSeating } = serviceHours(dateKey(now));
  const overstaying = new Set(
    store.reservations
      .filter((r) => r.status === "seated" && new Date(r.end) <= now)
      .map((r) => r.tableId),
  );
  const candidates = { ...store, tables: store.tables.filter((t) => !overstaying.has(t.id)) };
  const fitting = new Set(
    candidates.tables.filter((t) => t.capacity >= partySize).map((t) => t.id),
  );
  const starts = [
    now,
    ...store.reservations
      .filter((r) => isBlocking(r) && fitting.has(r.tableId) && new Date(r.end) > now)
      .map((r) => new Date(r.end)),
  ].sort((a, b) => a.getTime() - b.getTime());

  for (const start of starts) {
    if (start > lastSeating) {
      return null;
    }
    const table = findSmallestFreeTable(candidates, partySize, start, turnEnd(start), now);
    if (table) {
      return { start: start.toISOString(), label: formatZonedTime(start.toISOString()), tableName: table.name };
    }
  }
  return null;
}

export type WalkInInput = { partySize: number; guestName?: string; phone?: string };

export function addWalkIn(
  store: StoreData,
  input: WalkInInput,
  now: Date,
): Outcome<{ reservation: Reservation; tableName: string }> {
  const guestName = (input.guestName ?? "").trim();
  const phone = normalizePhone(input.phone ?? "");
  const error =
    validatePartySize(store, input.partySize) ??
    validateName(guestName, false) ??
    (phone === "" || isValidPhone(phone) ? null : "Enter a valid 10-digit mobile number or leave it empty.");
  if (error) {
    return fail("invalid", error);
  }

  const { open, lastSeating } = serviceHours(dateKey(now));
  if (now < open || now > lastSeating) {
    return fail(
      "invalid",
      `Walk-ins are seated from ${CFG.openTime} until last seating at ${CFG.lastSeatingTime}.`,
    );
  }

  const start = new Date(Math.floor(now.getTime() / MINUTE_MS) * MINUTE_MS);
  const end = turnEnd(start);
  const table = findSmallestFreeTable(store, input.partySize, start, end, now);
  if (!table) {
    const next = nextFreeTable(store, input.partySize, now);
    return fail(
      "conflict",
      next
        ? `No table for ${input.partySize} is free for a full ${CFG.turnTimeMinutes}-minute turn now. Next free: ${next.tableName} at ${next.label}.`
        : `No table for ${input.partySize} frees up for a full turn before last seating at ${CFG.lastSeatingTime}.`,
    );
  }

  const reservation = newReservation(
    store,
    {
      tableId: table.id,
      partySize: input.partySize,
      start: start.toISOString(),
      end: end.toISOString(),
      status: "seated",
      guestName: guestName || "Walk-in",
      phone,
      source: "walk_in",
      seatedAt: now.toISOString(),
    },
    now,
  );
  return {
    ok: true,
    value: { reservation, tableName: table.name },
    store: { ...store, reservations: [...store.reservations, reservation] },
  };
}

// ---------- Host: floor view ----------

export type FloorTable = TableRecord & {
  status: DerivedTableStatus;
  detail: string;
  late: boolean;
  /** Short time for the plan: "until 18:07", "16:57", "left 16:46", "next 19:00". */
  timeLabel?: string;
  guestName?: string;
  partySize?: number;
  reservationId?: string;
  /** Kitchen and payment, for example "Placed · Deposit". Absent when there is neither. */
  commerceLabel?: string;
};

export type HostReservation = Reservation & {
  tableName: string;
  startLabel: string;
  endLabel: string;
  late: boolean;
  actions: HostAction[];
  orderStatus: OrderStatus | null;
  orderId: string | null;
  paymentStanding: PaymentStanding;
};

export type HostView = {
  dateLabel: string;
  nowLabel: string;
  floor: FloorTable[];
  reservations: HostReservation[];
};

export function floorTable(store: StoreData, table: TableRecord, now: Date): FloorTable {
  const onTable = store.reservations.filter((r) => r.tableId === table.id).sort(byStart);

  const seated = onTable.find((r) => r.status === "seated");
  if (seated) {
    return {
      ...table,
      status: "seated",
      late: false,
      detail: `${seated.guestName} · ${seated.partySize} guests · until ${formatZonedTime(seated.end)}`,
      timeLabel: `until ${formatZonedTime(seated.end)}`,
      guestName: seated.guestName,
      partySize: seated.partySize,
      reservationId: seated.id,
    };
  }

  const reserved = onTable.find(
    (r) =>
      r.status === "booked" &&
      now.getTime() >= new Date(r.start).getTime() - GRACE_MS &&
      now < new Date(r.end),
  );
  if (reserved) {
    return {
      ...table,
      status: "reserved",
      late: isLate(reserved, now),
      detail: `${reserved.guestName} · ${reserved.partySize} guests · ${formatZonedTime(reserved.start)}`,
      timeLabel: formatZonedTime(reserved.start),
      guestName: reserved.guestName,
      partySize: reserved.partySize,
      reservationId: reserved.id,
    };
  }

  const done = onTable.find(
    (r) =>
      r.status === "completed" &&
      r.completedAt !== undefined &&
      now.getTime() - new Date(r.completedAt).getTime() < CFG.tableResetMinutes * MINUTE_MS,
  );
  if (done?.completedAt) {
    return {
      ...table,
      status: "done",
      late: false,
      detail: `Party left ${formatZonedTime(done.completedAt)} · reset the table`,
      timeLabel: `left ${formatZonedTime(done.completedAt)}`,
      reservationId: done.id,
    };
  }

  const today = dateKey(now);
  const next = onTable.find(
    (r) => r.status === "booked" && new Date(r.start) > now && dateKey(new Date(r.start)) === today,
  );
  return {
    ...table,
    status: "free",
    late: false,
    detail: next ? `Next booking ${formatZonedTime(next.start)}` : "No more bookings today",
    timeLabel: next ? `next ${formatZonedTime(next.start)}` : undefined,
    reservationId: next?.id,
  };
}

/**
 * Next moment a screen changes with no write: seating opens, a guest can no longer cancel online,
 * grace runs out (late, no-show), a turn ends, or a done table becomes free. Null when nothing is pending.
 */
export function nextTimeChange(store: StoreData, now: Date): Date | null {
  const resetMs = CFG.tableResetMinutes * MINUTE_MS;
  let next = Infinity;
  const consider = (ms: number) => {
    if (ms > now.getTime() && ms < next) next = ms;
  };
  for (const r of store.reservations) {
    const start = new Date(r.start).getTime();
    const end = new Date(r.end).getTime();
    if (r.status === "booked") {
      consider(start - GRACE_MS);
      consider(start);
      consider(start + GRACE_MS);
      consider(end);
    } else if (r.status === "seated") {
      consider(end);
    } else if (r.status === "completed" && r.completedAt) {
      consider(new Date(r.completedAt).getTime() + resetMs);
    }
  }
  return Number.isFinite(next) ? new Date(next) : null;
}

export function hostView(store: StoreData, now: Date): HostView {
  const today = dateKey(now);
  const tableName = new Map(store.tables.map((t) => [t.id, t.name]));
  const reservations = store.reservations
    .filter((r) => dateKey(new Date(r.start)) === today || r.status === "seated")
    .sort(byStart)
    .map((r) => ({
      ...r,
      tableName: tableName.get(r.tableId) ?? "—",
      startLabel: formatZonedTime(r.start),
      endLabel: formatZonedTime(r.end),
      late: isLate(r, now),
      actions: allowedActions(r, now),
      orderStatus: orderProgress(store, r.id),
      orderId: nextKitchenOrder(store, r.id)?.id ?? null,
      paymentStanding: billFor(store, r.id).standing,
    }));

  return {
    dateLabel: formatZonedDate(now.toISOString()),
    nowLabel: formatZonedTime(now.toISOString()),
    floor: store.tables.map((table) => {
      const base = floorTable(store, table, now);
      const label = base.reservationId ? commerceLabel(store, base.reservationId) : undefined;
      return label ? { ...base, commerceLabel: label } : base;
    }),
    reservations,
  };
}
