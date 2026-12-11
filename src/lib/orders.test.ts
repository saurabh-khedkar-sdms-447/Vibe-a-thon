import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { billFor } from "./bill";
import { MENU_ITEMS } from "./menu";
import { bookWithExtras, placeOrder, setOrderStatus, type LineInput } from "./orders";
import { RESTAURANT_CONFIG } from "./config";
import { applyHostAction } from "./reservations";
import { zonedTime } from "./time";
import type { StoreData } from "./types";

const at = (hm: string) => zonedTime("2026-12-11", hm);
const NOW = at("14:00");
const START = at("19:00").toISOString();

function base(): StoreData {
  return {
    tables: [
      { id: "a", name: "A2", capacity: 2 },
      { id: "b", name: "B2", capacity: 2 },
    ],
    reservations: [],
    menu: [...MENU_ITEMS],
    orders: [],
    payments: [],
  };
}

const guest = {
  guestName: "Asha",
  phone: "9876543210",
  partySize: 2,
  start: START,
  clientRequestId: "book-1",
  payDeposit: false,
  depositMethod: "card",
};

function book(store: StoreData, lines: LineInput[] = [], extra: Partial<typeof guest> = {}) {
  return bookWithExtras(store, { ...guest, lines, ...extra }, NOW);
}

describe("menu and totals", () => {
  it("seeds 15 dishes across categories, with veg, non-veg, and one unavailable", () => {
    assert.equal(MENU_ITEMS.length, 15);
    assert.ok(new Set(MENU_ITEMS.map((item) => item.category)).size >= 4);
    assert.ok(MENU_ITEMS.some((item) => item.diet === "veg"));
    assert.ok(MENU_ITEMS.some((item) => item.diet === "non_veg"));
    assert.equal(MENU_ITEMS.filter((item) => !item.available).length, 1);
    assert.ok(MENU_ITEMS.every((item) => Number.isInteger(item.pricePaise)));
  });

  it("bills the catalog price in paise, ignoring a later menu change", () => {
    const booked = book(base(), [
      { itemId: "butter-chicken", quantity: 1 },
      { itemId: "garlic-naan", quantity: 1 },
    ]);
    assert.ok(booked.ok);
    if (!booked.ok) return;
    assert.equal(booked.value.bill.foodPaise, 48_000 + 9_000);
    assert.equal(booked.value.bill.paidPaise, 0);
    assert.equal(booked.value.bill.duePaise, 57_000);
    assert.equal(booked.value.bill.standing, "unpaid");
    const repriced = {
      ...booked.store,
      menu: booked.store.menu?.map((item) => (item.id === "garlic-naan" ? { ...item, pricePaise: 1 } : item)),
    };
    assert.equal(billFor(repriced, booked.value.reservation.id).foodPaise, 57_000);
  });

  it("a ₹500 deposit is applied, and the standing follows what is still due", () => {
    const booked = book(base(), [{ itemId: "butter-chicken", quantity: 1 }, { itemId: "garlic-naan", quantity: 1 }], {
      payDeposit: true,
    });
    assert.ok(booked.ok);
    if (!booked.ok) return;
    assert.equal(RESTAURANT_CONFIG.depositPaise, 50_000);
    assert.equal(booked.value.bill.paidPaise, 50_000);
    assert.equal(booked.value.bill.duePaise, 7_000);
    assert.equal(booked.value.bill.standing, "deposit");
    assert.equal(booked.store.payments?.[0].amountPaise, 50_000);
  });

  it("a deposit that covers the food marks the bill paid", () => {
    const booked = book(base(), [{ itemId: "masala-chai", quantity: 1 }], { payDeposit: true });
    assert.ok(booked.ok);
    if (!booked.ok) return;
    assert.equal(booked.value.bill.foodPaise, 8_000);
    assert.equal(booked.value.bill.duePaise, 0);
    assert.equal(booked.value.bill.standing, "paid");
  });
});

describe("idempotent orders and payments", () => {
  it("the same booking request does not add a second order or a second deposit", () => {
    const first = book(base(), [{ itemId: "dal-tadka", quantity: 2 }], { payDeposit: true });
    assert.ok(first.ok);
    if (!first.ok) return;
    const second = book(first.store, [{ itemId: "dal-tadka", quantity: 2 }], { payDeposit: true });
    assert.ok(second.ok && second.value.duplicate);
    assert.equal(second.store.orders?.length, 1);
    assert.equal(second.store.payments?.length, 1);
    assert.equal(billFor(second.store, first.value.reservation.id).foodPaise, 56_000);
    assert.equal(billFor(second.store, first.value.reservation.id).paidPaise, 50_000);
  });

  it("repeating an order request returns the original, even if the dishes differ", () => {
    const booked = book(base());
    assert.ok(booked.ok);
    if (!booked.ok) return;
    const ref = booked.value.reservation.reference;
    const first = placeOrder(booked.store, ref, [{ itemId: "gulab-jamun", quantity: 1 }], "ord-req", NOW);
    assert.ok(first.ok);
    if (!first.ok) return;
    const second = placeOrder(first.store, ref, [{ itemId: "butter-chicken", quantity: 2 }], "ord-req", NOW);
    assert.ok(second.ok);
    if (!second.ok) return;
    assert.equal(second.value.id, first.value.id);
    assert.equal(second.store.orders?.length, 1);
    assert.equal(billFor(second.store, booked.value.reservation.id).foodPaise, 14_000);
  });
});

describe("invalid orders", () => {
  it("rejects an unavailable dish, a bad quantity, and an unknown dish without saving", () => {
    const store = base();
    for (const lines of [
      [{ itemId: "mango-season", quantity: 1 }],
      [{ itemId: "garlic-naan", quantity: 0 }],
      [{ itemId: "garlic-naan", quantity: 1.5 }],
      [{ itemId: "not-a-dish", quantity: 1 }],
    ]) {
      const result = book(store, lines);
      assert.equal(result.ok, false, JSON.stringify(lines));
      assert.equal(store.reservations.length, 0);
      assert.equal(store.orders?.length, 0);
    }
  });

  it("rejects an order on a cancelled booking", () => {
    const booked = book(base());
    assert.ok(booked.ok);
    if (!booked.ok) return;
    const cancelled = applyHostAction(booked.store, booked.value.reservation.id, "cancel", NOW);
    assert.ok(cancelled.ok);
    if (!cancelled.ok) return;
    const ordered = placeOrder(cancelled.store, booked.value.reservation.reference, [{ itemId: "garlic-naan", quantity: 1 }], "x", NOW);
    assert.equal(ordered.ok, false);
    assert.equal(cancelled.store.orders?.length ?? 0, 0);
  });

  it("serves an order one step at a time", () => {
    const booked = book(base(), [{ itemId: "garlic-naan", quantity: 1 }]);
    assert.ok(booked.ok);
    if (!booked.ok) return;
    const orderId = booked.store.orders?.[0].id ?? "";
    const skip = setOrderStatus(booked.store, orderId, "served");
    assert.equal(skip.ok, false);
    const preparing = setOrderStatus(booked.store, orderId, "preparing");
    assert.ok(preparing.ok);
    if (!preparing.ok) return;
    const served = setOrderStatus(preparing.store, orderId, "served");
    assert.ok(served.ok);
    if (!served.ok) return;
    const again = setOrderStatus(served.store, orderId, "served");
    assert.ok(again.ok);
    if (!again.ok) return;
    assert.equal(again.store, served.store);
  });
});
