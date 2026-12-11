import { billFor, refundedPaise, reservationByReference, settledPaise } from "./bill";
import { RESTAURANT_CONFIG as CFG } from "./config";
import type { Outcome } from "./reservations";
import type { PayMethod, Payment, Reservation, StoreData } from "./types";

type Reject = { ok: false; code: "invalid" | "not_found" | "conflict"; error: string };

export const SIMULATED_NOTE = "Payment is simulated. No card, UPI, or cash charge is made.";

const METHODS: readonly PayMethod[] = ["card", "upi", "pay_at_table"];

function fail(code: "invalid" | "not_found" | "conflict", error: string): Outcome<Payment> {
  return { ok: false, code, error };
}

function requestKey(value: string | undefined): string | undefined {
  const key = value?.trim().slice(0, 100);
  return key ? key : undefined;
}

function withPayment(store: StoreData, payment: Payment): StoreData {
  return { ...store, payments: [...(store.payments ?? []), payment] };
}

function sameRequest(store: StoreData, requestId: string | undefined, reservationId: string): Outcome<Payment> | null {
  if (!requestId) return null;
  const existing = (store.payments ?? []).find((payment) => payment.clientRequestId === requestId);
  if (!existing) return null;
  if (existing.reservationId !== reservationId) {
    return fail("conflict", "That request was already used.");
  }
  return { ok: true, store, value: existing };
}

function openReservation(store: StoreData, reference: string, allowCompleted: boolean): Reservation | Reject {
  const reservation = reservationByReference(store, reference);
  if (!reservation) return { ok: false, code: "not_found", error: "No booking matches that reference." };
  const open = reservation.status === "booked" || reservation.status === "seated";
  const payable = open || (allowCompleted && reservation.status === "completed");
  if (!payable) return { ok: false, code: "conflict", error: "This booking can no longer take a payment." };
  return reservation;
}

/**
 * Records the fixed booking deposit. The amount comes from config, never from the client.
 * A second attempt for the same booking returns the original row, so a retry cannot charge twice.
 */
export function payDeposit(
  store: StoreData,
  reference: string,
  method: PayMethod,
  clientRequestId: string | undefined,
  now: Date,
): Outcome<Payment> {
  if (method !== "card" && method !== "upi") {
    return fail("invalid", "A deposit uses simulated card or UPI.");
  }
  const found = openReservation(store, reference, false);
  if (!("id" in found)) return found;
  const requestId = requestKey(clientRequestId);
  const replay = sameRequest(store, requestId, found.id);
  if (replay) return replay;
  const existing = (store.payments ?? []).find((payment) => payment.reservationId === found.id && payment.purpose === "deposit");
  if (existing) return { ok: true, store, value: existing };

  const payment: Payment = {
    id: `pay-${globalThis.crypto.randomUUID()}`,
    reservationId: found.id,
    method,
    purpose: "deposit",
    amountPaise: CFG.depositPaise,
    settles: true,
    clientRequestId: requestId,
    createdAt: now.toISOString(),
  };
  return { ok: true, store: withPayment(store, payment), value: payment };
}

/**
 * Returns every settled simulated payment on a cancelled or no-show booking.
 * A second call returns the original refund and does not pay out again.
 */
export function refundSettled(
  store: StoreData,
  reservationId: string,
  now: Date,
): { store: StoreData; refundedPaise: number } {
  const existing = (store.payments ?? []).find((payment) => payment.reservationId === reservationId && payment.purpose === "refund");
  if (existing) return { store, refundedPaise: refundedPaise(store, reservationId) };
  const amountPaise = settledPaise(store, reservationId);
  if (amountPaise <= 0) return { store, refundedPaise: 0 };
  const source = (store.payments ?? []).find(
    (payment) => payment.reservationId === reservationId && payment.settles && payment.purpose !== "refund",
  );
  const payment: Payment = {
    id: `pay-${globalThis.crypto.randomUUID()}`,
    reservationId,
    method: source?.method === "upi" ? "upi" : "card",
    purpose: "refund",
    amountPaise,
    settles: true,
    clientRequestId: `refund:${reservationId}`,
    createdAt: now.toISOString(),
  };
  return { store: withPayment(store, payment), refundedPaise: amountPaise };
}

/**
 * Charges whatever is still due, computed here. Card and UPI settle; pay-at-table is only a note.
 * The same request id, or a second pay-at-table, returns the original row.
 */
export function payBill(
  store: StoreData,
  reference: string,
  method: PayMethod,
  clientRequestId: string | undefined,
  now: Date,
): Outcome<Payment> {
  if (!METHODS.includes(method)) {
    return fail("invalid", "Choose card, UPI, or pay at table.");
  }
  const found = openReservation(store, reference, true);
  if (!("id" in found)) return found;
  const requestId = requestKey(clientRequestId);
  const replay = sameRequest(store, requestId, found.id);
  if (replay) return replay;

  if (method === "pay_at_table") {
    const noted = (store.payments ?? []).find(
      (payment) => payment.reservationId === found.id && payment.method === "pay_at_table",
    );
    if (noted) return { ok: true, store, value: noted };
  }

  const due = billFor(store, found.id).duePaise;
  if (due <= 0) return fail("conflict", "Nothing left to pay.");

  const payment: Payment = {
    id: `pay-${globalThis.crypto.randomUUID()}`,
    reservationId: found.id,
    method,
    purpose: "bill",
    amountPaise: due,
    settles: method !== "pay_at_table",
    clientRequestId: requestId,
    createdAt: now.toISOString(),
  };
  return { ok: true, store: withPayment(store, payment), value: payment };
}
