import { billFor, reservationByReference } from "./bill";
import { MENU_ITEMS } from "./menu";
import { payDeposit, SIMULATED_NOTE } from "./payments";
import { createBooking, toGuestView, type BookingInput, type Outcome } from "./reservations";
import { formatZoned } from "./time";
import type { MenuItem, Order, OrderLine, OrderStatus, Reservation, ReservationStatus, StoreData } from "./types";

const MAX_QTY = 10;
const MAX_LINES = 15;
const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = { placed: "preparing", preparing: "served" };

export type LineInput = { itemId: string; quantity: number };

export type TableView = {
  reference: string;
  guestName: string;
  partySize: number;
  whenLabel: string;
  tableName: string;
  status: ReservationStatus;
  canOrder: boolean;
  canPay: boolean;
  payAtTable: boolean;
  menu: MenuItem[];
  orders: Array<{ id: string; status: OrderStatus; lines: OrderLine[]; createdAt: string }>;
  bill: ReturnType<typeof billFor>;
  simulatedNote: string;
};

function fail<T>(code: "invalid" | "not_found" | "conflict", error: string): Outcome<T> {
  return { ok: false, code, error };
}

function requestKey(value: string | undefined): string | undefined {
  const key = value?.trim().slice(0, 100);
  return key ? key : undefined;
}

export function parseLines(value: unknown): LineInput[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_LINES + 1).map((row) => {
    if (!row || typeof row !== "object") return { itemId: "", quantity: Number.NaN };
    const record = row as Record<string, unknown>;
    const quantity = typeof record.quantity === "number" ? record.quantity : Number(record.quantity);
    return { itemId: typeof record.itemId === "string" ? record.itemId : "", quantity };
  });
}

function checkedLines(store: StoreData, lines: LineInput[]): { ok: true; lines: LineInput[] } | { ok: false; error: string } {
  if (lines.length === 0) return { ok: false, error: "Choose at least one dish." };
  const merged = new Map<string, number>();
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_QTY) {
      return { ok: false, error: "Quantity must be a whole number from 1 to 10." };
    }
    merged.set(line.itemId, (merged.get(line.itemId) ?? 0) + line.quantity);
  }
  if (merged.size > MAX_LINES) return { ok: false, error: "Too many dishes in one order." };
  for (const quantity of merged.values()) {
    if (quantity > MAX_QTY) return { ok: false, error: "Quantity must be a whole number from 1 to 10." };
  }
  const menu = new Map((store.menu ?? MENU_ITEMS).map((item) => [item.id, item]));
  for (const itemId of merged.keys()) {
    const item = menu.get(itemId);
    if (!item) return { ok: false, error: "That dish is not on the menu." };
    if (!item.available) return { ok: false, error: `${item.name} is not available today.` };
  }
  return { ok: true, lines: [...merged].map(([itemId, quantity]) => ({ itemId, quantity })) };
}

function snapshot(store: StoreData, lines: LineInput[]): OrderLine[] {
  const menu = new Map((store.menu ?? MENU_ITEMS).map((item) => [item.id, item]));
  return lines.map((line) => {
    const item = menu.get(line.itemId)!;
    return { menuItemId: item.id, name: item.name, quantity: line.quantity, unitPricePaise: item.pricePaise };
  });
}

function canOrder(status: ReservationStatus): boolean {
  return status === "booked" || status === "seated";
}

export function placeOrder(
  store: StoreData,
  reference: string,
  lines: LineInput[],
  clientRequestId: string | undefined,
  now: Date,
): Outcome<Order> {
  const reservation = reservationByReference(store, reference);
  if (!reservation) return fail("not_found", "No booking matches that reference.");
  const requestId = requestKey(clientRequestId);
  if (requestId) {
    const existing = (store.orders ?? []).find((order) => order.clientRequestId === requestId);
    if (existing) {
      if (existing.reservationId !== reservation.id) return fail("conflict", "That request was already used.");
      return { ok: true, store, value: existing };
    }
  }
  if (!canOrder(reservation.status)) return fail("conflict", "This booking can no longer take orders.");
  const checked = checkedLines(store, lines);
  if (!checked.ok) return fail("invalid", checked.error);

  const order: Order = {
    id: `ord-${globalThis.crypto.randomUUID()}`,
    reservationId: reservation.id,
    status: "placed",
    lines: snapshot(store, checked.lines),
    clientRequestId: requestId,
    createdAt: now.toISOString(),
  };
  return { ok: true, store: { ...store, orders: [...(store.orders ?? []), order] }, value: order };
}

/** One step only: placed → preparing → served. Repeating the current step is a no-op. */
export function setOrderStatus(store: StoreData, orderId: string, status: OrderStatus): Outcome<Order> {
  const order = (store.orders ?? []).find((item) => item.id === orderId);
  if (!order) return fail("not_found", "No order matches that id.");
  if (order.status === status) return { ok: true, store, value: order };
  if (NEXT_STATUS[order.status] !== status) {
    return fail("conflict", "Move the order to preparing before it can be served.");
  }
  const updated: Order = { ...order, status };
  return {
    ok: true,
    value: updated,
    store: { ...store, orders: (store.orders ?? []).map((item) => (item.id === order.id ? updated : item)) },
  };
}

export function bookWithExtras(
  store: StoreData,
  input: BookingInput & { lines: LineInput[]; payDeposit: boolean; depositMethod: string },
  now: Date,
): Outcome<{ reservation: Reservation; duplicate: boolean; bill: ReturnType<typeof billFor> }> {
  if (input.lines.length > 0) {
    const checked = checkedLines(store, input.lines);
    if (!checked.ok) return fail("invalid", checked.error);
  }
  if (input.payDeposit && input.depositMethod !== "card" && input.depositMethod !== "upi") {
    return fail("invalid", "A deposit uses simulated card or UPI.");
  }

  const booked = createBooking(store, input, now);
  if (!booked.ok) return booked;
  if (booked.value.duplicate) {
    return {
      ok: true,
      store: booked.store,
      value: { ...booked.value, bill: billFor(booked.store, booked.value.reservation.id) },
    };
  }

  let next = booked.store;
  const reference = booked.value.reservation.reference;
  const requestId = input.clientRequestId?.trim();
  if (input.lines.length > 0) {
    const placed = placeOrder(next, reference, input.lines, requestId ? `${requestId}:order` : undefined, now);
    if (!placed.ok) return placed;
    next = placed.store;
  }
  if (input.payDeposit) {
    const method = input.depositMethod === "upi" ? "upi" : "card";
    const paid = payDeposit(next, reference, method, requestId ? `${requestId}:deposit` : undefined, now);
    if (!paid.ok) return paid;
    next = paid.store;
  }
  return {
    ok: true,
    store: next,
    value: { reservation: booked.value.reservation, duplicate: false, bill: billFor(next, booked.value.reservation.id) },
  };
}

export function tableView(store: StoreData, reference: string): { ok: true; value: TableView } | { ok: false; code: "not_found"; error: string } {
  const reservation = reservationByReference(store, reference);
  if (!reservation) return { ok: false, code: "not_found", error: "No booking matches that reference." };
  const bill = billFor(store, reservation.id);
  const open = canOrder(reservation.status);
  return {
    ok: true,
    value: {
      reference: reservation.reference,
      guestName: reservation.guestName,
      partySize: reservation.partySize,
      whenLabel: formatZoned(reservation.start),
      tableName: store.tables.find((table) => table.id === reservation.tableId)?.name ?? "—",
      status: reservation.status,
      canOrder: open,
      canPay: (open || reservation.status === "completed") && bill.duePaise > 0,
      payAtTable: (store.payments ?? []).some(
        (payment) => payment.reservationId === reservation.id && payment.method === "pay_at_table",
      ),
      menu: store.menu ?? [...MENU_ITEMS],
      orders: (store.orders ?? [])
        .filter((order) => order.reservationId === reservation.id)
        .map((order) => ({ id: order.id, status: order.status, lines: order.lines, createdAt: order.createdAt })),
      bill,
      simulatedNote: SIMULATED_NOTE,
    },
  };
}

export function guestBill(reservation: Reservation, store: StoreData, now: Date) {
  return { reservation: toGuestView(reservation, now), bill: billFor(store, reservation.id), simulatedNote: SIMULATED_NOTE };
}
