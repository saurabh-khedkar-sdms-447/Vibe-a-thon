import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { billFor } from "./bill";
import { MENU_ITEMS } from "./menu";
import { bookWithExtras } from "./orders";
import { payBill, payDeposit, refundSettled } from "./payments";
import { applyHostAction, cancelGuestReservation } from "./reservations";
import { zonedTime } from "./time";
import type { StoreData } from "./types";

const NOW = zonedTime("2026-12-11", "14:00");

function booked(): StoreData {
  const result = bookWithExtras(
    {
      tables: [{ id: "a", name: "A2", capacity: 2 }],
      reservations: [],
      menu: [...MENU_ITEMS],
      orders: [],
      payments: [],
    },
    {
      guestName: "Asha",
      phone: "9876543210",
      partySize: 2,
      start: zonedTime("2026-12-11", "19:00").toISOString(),
      clientRequestId: "book-pay",
      lines: [
        { itemId: "butter-chicken", quantity: 1 },
        { itemId: "garlic-naan", quantity: 1 },
      ],
      payDeposit: true,
      depositMethod: "card",
    },
    NOW,
  );
  if (!result.ok) throw new Error(result.error);
  return result.store;
}

describe("simulated payments", () => {
  it("charges the server-side balance once, and a retry does not charge again", () => {
    const store = booked();
    const ref = store.reservations[0].reference;
    assert.equal(billFor(store, store.reservations[0].id).duePaise, 7_000);
    const first = payBill(store, ref, "upi", "pay-1", NOW);
    assert.ok(first.ok);
    if (!first.ok) return;
    assert.equal(first.value.amountPaise, 7_000);
    assert.equal(first.value.settles, true);
    const retry = payBill(first.store, ref, "card", "pay-1", NOW);
    assert.ok(retry.ok);
    if (!retry.ok) return;
    assert.equal(retry.value.id, first.value.id);
    assert.equal(retry.store.payments?.length, 2);
    assert.equal(billFor(retry.store, store.reservations[0].id).paidPaise, 57_000);
    assert.equal(billFor(retry.store, store.reservations[0].id).standing, "paid");
    const extra = payBill(retry.store, ref, "card", "pay-2", NOW);
    assert.equal(extra.ok, false);
    assert.equal(retry.store.payments?.length, 2);
  });

  it("pay at table records the choice and does not reduce the due amount", () => {
    const store = booked();
    const ref = store.reservations[0].reference;
    const noted = payBill(store, ref, "pay_at_table", "table-1", NOW);
    assert.ok(noted.ok);
    if (!noted.ok) return;
    assert.equal(noted.value.settles, false);
    assert.equal(noted.value.amountPaise, 7_000);
    assert.equal(billFor(noted.store, store.reservations[0].id).duePaise, 7_000);
    assert.equal(billFor(noted.store, store.reservations[0].id).standing, "deposit");
    const again = payBill(noted.store, ref, "pay_at_table", "table-2", NOW);
    assert.ok(again.ok);
    if (!again.ok) return;
    assert.equal(again.value.id, noted.value.id);
    assert.equal(again.store.payments?.length, noted.store.payments?.length);
  });

  it("rejects a second deposit method and a deposit on a missing booking", () => {
    const store = booked();
    const ref = store.reservations[0].reference;
    const again = payDeposit(store, ref, "upi", "deposit-2", NOW);
    assert.ok(again.ok);
    if (!again.ok) return;
    assert.equal(again.store, store);
    assert.equal(again.value.method, "card");
    const atTable = payDeposit(store, ref, "pay_at_table", "deposit-3", NOW);
    assert.equal(atTable.ok, false);
    const missing = payBill(store, "TF-NONE", "card", "nope", NOW);
    assert.equal(missing.ok, false);
    if (missing.ok) return;
    assert.equal(missing.code, "not_found");
  });

  it("cancelling refunds settled paise once", () => {
    const store = booked();
    const reservation = store.reservations[0];
    const cancelled = cancelGuestReservation(store, reservation.reference, "9876543210", NOW);
    assert.ok(cancelled.ok);
    if (!cancelled.ok) return;
    assert.equal(cancelled.value.refundedPaise, 50_000);
    assert.equal(billFor(cancelled.store, reservation.id).paidPaise, 0);
    const refunds = (cancelled.store.payments ?? []).filter((payment) => payment.purpose === "refund");
    assert.equal(refunds.length, 1);
    assert.equal(refunds[0].amountPaise, 50_000);
    const again = refundSettled(cancelled.store, reservation.id, NOW);
    assert.equal(again.store, cancelled.store);
    assert.equal(again.refundedPaise, 50_000);
    assert.equal((again.store.payments ?? []).filter((payment) => payment.purpose === "refund").length, 1);
  });

  it("a no-show refunds the deposit, and a booking with nothing settled refunds nothing", () => {
    const store = booked();
    const reservation = store.reservations[0];
    const late = zonedTime("2026-12-11", "19:20");
    const noShow = applyHostAction(store, reservation.id, "no_show", late);
    assert.ok(noShow.ok);
    if (!noShow.ok) return;
    assert.equal(noShow.value.refundedPaise, 50_000);
    assert.equal(billFor(noShow.store, reservation.id).paidPaise, 0);

    const plain = bookWithExtras(
      { tables: [{ id: "a", name: "A2", capacity: 2 }], reservations: [], menu: [], orders: [], payments: [] },
      {
        guestName: "Asha",
        phone: "9876543210",
        partySize: 2,
        start: zonedTime("2026-12-11", "19:00").toISOString(),
        clientRequestId: "plain",
        lines: [],
        payDeposit: false,
        depositMethod: "card",
      },
      NOW,
    );
    assert.ok(plain.ok);
    if (!plain.ok) return;
    const cancelled = applyHostAction(plain.store, plain.value.reservation.id, "cancel", NOW);
    assert.ok(cancelled.ok);
    if (!cancelled.ok) return;
    assert.equal(cancelled.value.refundedPaise, 0);
    assert.equal((cancelled.store.payments ?? []).length, 0);
  });
});
