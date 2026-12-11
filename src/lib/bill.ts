import type { Order, OrderStatus, PaymentStanding, Reservation, StoreData } from "./types";

export type Bill = {
  foodPaise: number;
  paidPaise: number;
  duePaise: number;
  standing: PaymentStanding;
};

const ORDER_WORD: Record<OrderStatus, string> = {
  placed: "Placed",
  preparing: "Preparing",
  served: "Served",
};

const PAY_WORD: Record<PaymentStanding, string> = {
  unpaid: "Unpaid",
  deposit: "Deposit",
  paid: "Paid",
};

export function formatRupees(paise: number): string {
  const abs = Math.abs(Math.trunc(paise));
  return `${paise < 0 ? "-" : ""}₹${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function ordersFor(store: StoreData, reservationId: string): Order[] {
  return (store.orders ?? []).filter((order) => order.reservationId === reservationId);
}

export function foodTotalPaise(store: StoreData, reservationId: string): number {
  return ordersFor(store, reservationId)
    .flatMap((order) => order.lines)
    .reduce((sum, line) => sum + line.quantity * line.unitPricePaise, 0);
}

/** Money actually received, minus simulated refunds. "Pay at table" is recorded but does not count. */
export function settledPaise(store: StoreData, reservationId: string): number {
  return (store.payments ?? [])
    .filter((payment) => payment.reservationId === reservationId && payment.settles)
    .reduce((sum, payment) => sum + (payment.purpose === "refund" ? -payment.amountPaise : payment.amountPaise), 0);
}

export function refundedPaise(store: StoreData, reservationId: string): number {
  return (store.payments ?? [])
    .filter((payment) => payment.reservationId === reservationId && payment.purpose === "refund")
    .reduce((sum, payment) => sum + payment.amountPaise, 0);
}

export function standingFrom(foodPaise: number, paidPaise: number): PaymentStanding {
  if (paidPaise <= 0) return "unpaid";
  if (foodPaise > 0 && paidPaise >= foodPaise) return "paid";
  return "deposit";
}

export function billFor(store: StoreData, reservationId: string): Bill {
  const foodPaise = foodTotalPaise(store, reservationId);
  const paidPaise = settledPaise(store, reservationId);
  return {
    foodPaise,
    paidPaise,
    duePaise: Math.max(0, foodPaise - paidPaise),
    standing: standingFrom(foodPaise, paidPaise),
  };
}

/** Least-advanced kitchen status, so a new plate keeps the table on "placed". */
export function orderProgress(store: StoreData, reservationId: string): OrderStatus | null {
  const orders = ordersFor(store, reservationId);
  if (orders.length === 0) return null;
  if (orders.some((order) => order.status === "placed")) return "placed";
  if (orders.some((order) => order.status === "preparing")) return "preparing";
  return "served";
}

/** The order a host tap should move: oldest placed, otherwise oldest preparing. */
export function nextKitchenOrder(store: StoreData, reservationId: string): Order | null {
  const orders = ordersFor(store, reservationId);
  return orders.find((order) => order.status === "placed") ?? orders.find((order) => order.status === "preparing") ?? null;
}

export function commerceLabel(store: StoreData, reservationId: string): string | undefined {
  const progress = orderProgress(store, reservationId);
  const standing = billFor(store, reservationId).standing;
  if (!progress && standing === "unpaid") return undefined;
  const parts: string[] = [];
  if (progress) parts.push(ORDER_WORD[progress]);
  if (progress || standing !== "unpaid") parts.push(PAY_WORD[standing]);
  return parts.join(" · ");
}

export function reservationByReference(store: StoreData, reference: string): Reservation | undefined {
  const ref = reference.trim().toUpperCase();
  return store.reservations.find((reservation) => reservation.reference === ref);
}
