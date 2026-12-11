"use client";

import { useRef, useState } from "react";
import { MenuPicker } from "@/components/MenuPicker";
import { ReservationBadge } from "@/components/ReservationBadge";
import { SimulatedNote } from "@/components/SimulatedNote";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { requestJson, newRequestId } from "@/lib/api-client";
import { formatRupees } from "@/lib/bill";
import { useLiveUpdates } from "@/lib/live-client";
import type { TableView } from "@/lib/orders";
import type { PayMethod } from "@/lib/types";

const PAY_LABEL: Record<PayMethod, string> = {
  card: "Card",
  upi: "UPI",
  pay_at_table: "Pay at table",
};

export function TableSession({ initial }: { initial: TableView }) {
  const [view, setView] = useState(initial);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const orderRequest = useRef<string | null>(null);
  const payRequest = useRef<string | null>(null);
  const refreshSeq = useRef(0);

  function applyView(next: TableView, token: number) {
    if (token !== refreshSeq.current) return;
    setView(next);
  }

  useLiveUpdates(() => {
    const token = ++refreshSeq.current;
    void requestJson<TableView>(`/api/table/${encodeURIComponent(view.reference)}`).then((result) => {
      if (result.ok) applyView(result.data, token);
    });
  });

  const lines = Object.entries(quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([itemId, quantity]) => ({ itemId, quantity }));

  async function sendOrder() {
    if (busy || lines.length === 0) return;
    setBusy(true);
    setError("");
    setNotice("");
    orderRequest.current ??= newRequestId();
    const token = ++refreshSeq.current;
    const result = await requestJson<{ table: TableView }>(`/api/table/${encodeURIComponent(view.reference)}/orders`, {
      method: "POST",
      body: { lines, clientRequestId: orderRequest.current },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    orderRequest.current = null;
    setQuantities({});
    applyView(result.data.table, token);
    setNotice("Order sent to the kitchen.");
  }

  async function pay(method: PayMethod) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    payRequest.current ??= newRequestId();
    const token = ++refreshSeq.current;
    const result = await requestJson<{ table: TableView; simulatedNote: string }>(
      `/api/table/${encodeURIComponent(view.reference)}/pay`,
      { method: "POST", body: { method, clientRequestId: payRequest.current } },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    payRequest.current = null;
    applyView(result.data.table, token);
    setNotice(
      method === "pay_at_table"
        ? "We'll collect the balance at the table. No charge was taken."
        : `${PAY_LABEL[method]} payment recorded. ${result.data.simulatedNote}`,
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">Table {view.tableName}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{view.guestName}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <span className="font-mono font-semibold tracking-wider text-ink">{view.reference}</span>
          <ReservationBadge status={view.status} />
          <span>
            {view.whenLabel} · {view.partySize} {view.partySize === 1 ? "guest" : "guests"}
          </span>
        </p>
        <SimulatedNote note={view.simulatedNote} />
      </header>

      <section aria-labelledby="bill-heading" className="rounded-md border border-line bg-surface p-4 shadow-sm">
        <h2 id="bill-heading" className="text-base font-semibold">
          Bill
        </h2>
        {view.orders.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nothing ordered yet.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {view.orders.map((order) => (
              <li key={order.id} className="text-sm">
                <p className="font-medium capitalize">{order.status}</p>
                <ul className="mt-1 text-muted">
                  {order.lines.map((line) => (
                    <li key={line.menuItemId} className="flex justify-between gap-3">
                      <span>
                        {line.quantity} × {line.name}
                      </span>
                      <span className="tabular-nums">{formatRupees(line.quantity * line.unitPricePaise)}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
        <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1 border-t border-line pt-3 text-sm">
          <dt className="text-muted">Food</dt>
          <dd className="tabular-nums">{formatRupees(view.bill.foodPaise)}</dd>
          <dt className="text-muted">Paid</dt>
          <dd className="tabular-nums">{formatRupees(view.bill.paidPaise)}</dd>
          <dt className="font-medium">Due</dt>
          <dd className="font-semibold tabular-nums">{formatRupees(view.bill.duePaise)}</dd>
        </dl>
        <p className="mt-2 text-xs capitalize text-muted">Payment: {view.bill.standing}</p>
        {view.payAtTable ? <p className="mt-1 text-xs text-muted">Pay at the table is selected. No charge was taken.</p> : null}
      </section>

      {view.canPay ? (
        <section aria-labelledby="pay-heading" className="flex flex-col gap-3">
          <h2 id="pay-heading" className="text-base font-semibold">
            Pay {formatRupees(view.bill.duePaise)}
          </h2>
          <div className="flex flex-wrap gap-2">
            {(["card", "upi", "pay_at_table"] as const).map((method) => (
              <Button key={method} variant={method === "pay_at_table" ? "secondary" : "primary"} disabled={busy} onClick={() => void pay(method)}>
                {busy ? "…" : PAY_LABEL[method]}
              </Button>
            ))}
          </div>
        </section>
      ) : null}

      {view.canOrder ? (
        <section aria-labelledby="order-heading" className="flex flex-col gap-4">
          <h2 id="order-heading" className="text-base font-semibold">
            Order more
          </h2>
          <MenuPicker menu={view.menu} quantities={quantities} onChange={(itemId, quantity) => setQuantities((current) => ({ ...current, [itemId]: quantity }))} />
          <Button type="button" disabled={busy || lines.length === 0} onClick={() => void sendOrder()}>
            {busy ? "Sending…" : "Send order"}
          </Button>
        </section>
      ) : (
        <p className="text-sm text-muted">This booking can no longer take new orders.</p>
      )}

      <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
        {error ? <Alert tone="error">{error}</Alert> : null}
        {notice ? <Alert tone="success">{notice}</Alert> : null}
      </div>
    </div>
  );
}
