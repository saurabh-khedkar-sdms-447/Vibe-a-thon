"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { FloorLegend, FloorPlan } from "@/components/FloorPlan";
import { LiveIndicator } from "@/components/LiveIndicator";
import { LateBadge, ReservationBadge } from "@/components/ReservationBadge";
import { SimulatedNote } from "@/components/SimulatedNote";
import { Badge } from "@/components/ui/Badge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { requestJson } from "@/lib/api-client";
import { formatRupees } from "@/lib/bill";
import { useLiveUpdates } from "@/lib/live-client";
import { mergeHostView } from "@/lib/merge-view";
import type { HostAction, HostReservation, HostView } from "@/lib/reservations";
import type { PaymentStanding, Reservation } from "@/lib/types";

const HIGHLIGHT_MS = 2_000;

const ACTION_LABEL: Record<HostAction, string> = {
  seat: "Seat",
  complete: "Complete",
  cancel: "Cancel",
  no_show: "No-show",
};

const ACTION_DONE: Record<HostAction, string> = {
  seat: "seated",
  complete: "completed, table released",
  cancel: "cancelled, table released",
  no_show: "marked as no-show, table released",
};

type Confirmable = { reservation: HostReservation; action: "cancel" | "no_show" };

const GROUPS: Array<{ title: string; empty: string; match: (r: HostReservation) => boolean }> = [
  { title: "Seated now", empty: "No parties seated.", match: (r) => r.status === "seated" },
  { title: "Upcoming", empty: "No more bookings today.", match: (r) => r.status === "booked" },
  {
    title: "Finished",
    empty: "Nothing finished yet today.",
    match: (r) => r.status === "completed" || r.status === "cancelled" || r.status === "no_show",
  },
];

export function HostDashboard({ initial, role, username }: { initial: HostView; role: "host" | "manager"; username: string }) {
  const router = useRouter();
  const [view, setViewState] = useState(initial);
  const setView = useCallback((next: HostView) => setViewState((previous) => mergeHostView(previous, next)), []);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirmable | null>(null);
  const [walkInParty, setWalkInParty] = useState("2");
  const [walkInName, setWalkInName] = useState("");
  const [walkInBusy, setWalkInBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const inFlight = useRef(false);
  const again = useRef(false);

  /** Fetches the floor; live updates arriving mid-fetch are folded into one follow-up fetch. */
  const refresh = useCallback(
    async (silent = false) => {
      if (inFlight.current) {
        again.current = true;
        return;
      }
      inFlight.current = true;
      if (!silent) setRefreshing(true);
      do {
        again.current = false;
        const result = await requestJson<HostView>("/api/host");
        if (result.ok) {
          setView(result.data);
          setRefreshError("");
        } else {
          setRefreshError(`Could not refresh the floor: ${result.error}. Showing the last known state.`);
        }
      } while (again.current);
      inFlight.current = false;
      if (!silent) setRefreshing(false);
    },
    [setView],
  );

  const liveStatus = useLiveUpdates(() => void refresh(true));

  useEffect(
    () => () => {
      if (highlightTimer.current) clearTimeout(highlightTimer.current);
    },
    [],
  );

  const showReservation = useCallback((reservationId: string) => {
    const row = document.getElementById(`reservation-${reservationId}`);
    if (!row) return;
    row.scrollIntoView({ behavior: "smooth", block: "center" });
    row.focus({ preventScroll: true });
    setHighlightId(reservationId);
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlightId(null), HIGHLIGHT_MS);
  }, []);

  async function runAction(reservation: HostReservation, action: HostAction) {
    if (pendingId) return;
    setPendingId(reservation.id);
    setError("");
    setNotice("");
    const result = await requestJson<{ view: HostView; refundedPaise?: number }>(`/api/host/reservations/${reservation.id}`, {
      method: "POST",
      body: { action },
    });
    setPendingId(null);
    setConfirm(null);
    if (!result.ok) {
      setError(`${reservation.reference}: ${result.error}`);
      void refresh();
      return;
    }
    setView(result.data.view);
    const refunded = result.data.refundedPaise ?? 0;
    setNotice(
      refunded > 0
        ? `${reservation.reference} (${reservation.guestName}) ${ACTION_DONE[action]}. Simulated refund ${formatRupees(refunded)}.`
        : `${reservation.reference} (${reservation.guestName}) ${ACTION_DONE[action]}.`,
    );
  }

  const runActionRef = useRef(runAction);
  useEffect(() => {
    runActionRef.current = runAction;
  });
  const onAction = useCallback((reservation: HostReservation, action: HostAction) => {
    if (action === "cancel" || action === "no_show") {
      setConfirm({ reservation, action });
      return;
    }
    void runActionRef.current(reservation, action);
  }, []);

  async function advanceOrder(row: HostReservation) {
    if (!row.orderId || pendingId) return;
    const status = row.orderStatus === "placed" ? "preparing" : "served";
    setPendingId(row.orderId);
    setError("");
    setNotice("");
    const result = await requestJson<{ view: HostView }>(`/api/host/orders/${row.orderId}`, {
      method: "POST",
      body: { status },
    });
    setPendingId(null);
    if (!result.ok) {
      setError(result.error);
      void refresh();
      return;
    }
    setView(result.data.view);
    setNotice(`${row.guestName}'s order is ${status}.`);
  }

  async function refund(row: HostReservation) {
    if (pendingId) return;
    setPendingId(row.id);
    setError("");
    setNotice("");
    const result = await requestJson<{ refundedPaise: number }>("/api/host/refunds", {
      method: "POST",
      body: { reservationId: row.id },
    });
    setPendingId(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice(
      result.data.refundedPaise > 0
        ? `Simulated refund ${formatRupees(result.data.refundedPaise)} for ${row.guestName}.`
        : `Nothing to refund for ${row.guestName}.`,
    );
    void refresh();
  }

  const advanceRef = useRef(advanceOrder);
  useEffect(() => {
    advanceRef.current = advanceOrder;
  });
  const onAdvance = useCallback((row: HostReservation) => {
    void advanceRef.current(row);
  }, []);

  async function addWalkIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (walkInBusy) return;
    setWalkInBusy(true);
    setError("");
    setNotice("");
    const result = await requestJson<{ view: HostView; tableName: string; reservation: Reservation }>(
      "/api/host/walk-ins",
      { method: "POST", body: { partySize: Number(walkInParty), guestName: walkInName } },
    );
    setWalkInBusy(false);
    if (!result.ok) {
      setError(`Walk-in: ${result.error}`);
      return;
    }
    setView(result.data.view);
    setWalkInName("");
    setNotice(`Walk-in for ${result.data.reservation.partySize} seated at ${result.data.tableName}.`);
  }

  const maxCapacity = Math.max(0, ...view.floor.map((table) => table.capacity));
  const attention = [
    ...view.reservations
      .filter((r) => r.late)
      .map((r) => ({ id: r.id, text: `${r.guestName} is late for ${r.startLabel}`, where: r.tableName })),
    ...view.floor
      .filter((t) => t.status === "done")
      .map((t) => ({ id: t.reservationId ?? t.id, text: "Reset after the party left", where: t.name })),
    ...view.reservations
      .filter((r) => (r.status === "booked" || r.status === "seated") && r.orderStatus === "placed" && r.orderId)
      .map((r) => ({ id: r.id, text: `${r.guestName}'s order is waiting`, where: r.tableName })),
  ];

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">Floor</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
              <LiveIndicator status={liveStatus} />
              {view.dateLabel} · updated {view.nowLabel}
            </p>
            <SimulatedNote />
            <p className="mt-1 text-xs text-muted">
              Signed in as {username} ({role})
              {role === "manager" ? (
                <>
                  {" · "}
                  <Link href="/staff/menu" className="font-medium text-ink underline decoration-line-strong underline-offset-4">
                    Menu
                  </Link>
                </>
              ) : null}
              {" · "}
              <button
                type="button"
                className="font-medium text-ink underline decoration-line-strong underline-offset-4"
                onClick={() => {
                  void requestJson("/api/logout", { method: "POST", body: {} }).then(() => {
                    router.push("/login");
                  });
                }}
              >
                Log out
              </button>
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => void refresh()}
            disabled={refreshing}
            aria-label={refreshing ? "Refreshing the floor" : "Refresh the floor"}
            className="max-sm:size-10 max-sm:px-0"
          >
            <Icon name="refresh" className={`size-4 ${refreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">{refreshing ? "Refreshing…" : "Refresh"}</span>
          </Button>
        </div>
        <FloorLegend floor={view.floor} />
      </header>

      <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
        {refreshError ? <Alert tone="error">{refreshError}</Alert> : null}
        {error ? <Alert tone="error">{error}</Alert> : null}
        {notice ? <Alert tone="success">{notice}</Alert> : null}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section aria-labelledby="floor-heading" className="min-w-0">
          <h2 id="floor-heading" className="sr-only">
            Floor plan
          </h2>
          <FloorPlan floor={view.floor} onSelect={showReservation} />
        </section>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-20">
          <section aria-labelledby="walkin-heading" className="rounded-md border border-line bg-surface p-4 shadow-sm">
            <h2 id="walkin-heading" className="text-base font-semibold">
              Seat a walk-in
            </h2>
            <p className="mt-0.5 text-xs text-muted">Smallest table that stays free for a full turn.</p>
            <form onSubmit={addWalkIn} className="mt-4 flex flex-col gap-3">
              <div className="grid grid-cols-[6rem_1fr] gap-3">
                <Select
                  label="Party"
                  name="walkInParty"
                  value={walkInParty}
                  onChange={(e) => setWalkInParty(e.target.value)}
                  options={Array.from({ length: maxCapacity }, (_, i) => ({ value: String(i + 1), label: `${i + 1}` }))}
                />
                <Input
                  label="Name (optional)"
                  name="walkInName"
                  maxLength={80}
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={walkInBusy || maxCapacity === 0}>
                {walkInBusy ? "Seating…" : "Seat walk-in"}
              </Button>
            </form>
          </section>

          <section aria-labelledby="attention-heading">
            <h2 id="attention-heading" className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Needs attention
            </h2>
            {attention.length === 0 ? (
              <p className="mt-2 text-sm text-muted">All clear.</p>
            ) : (
              <ul className="mt-2 flex flex-col divide-y divide-line border-y border-line">
                {attention.map((item) => (
                  <li key={item.id + item.where}>
                    <button
                      type="button"
                      onClick={() => showReservation(item.id)}
                      className="flex w-full items-center justify-between gap-3 py-2 text-left text-sm transition-colors hover:text-accent"
                    >
                      <span className="flex items-center gap-2">
                        <Icon name="clock" className="size-4 text-late" />
                        {item.text}
                      </span>
                      <span className="font-semibold">{item.where}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      <section aria-labelledby="today-heading" className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
          <h2 id="today-heading" className="text-lg font-semibold tracking-tight">
            Today&apos;s reservations
          </h2>
          <span className="text-sm text-muted tabular-nums">{view.reservations.length} total</span>
        </div>
        {view.reservations.length === 0 ? (
          <p className="rounded-md border border-dashed border-line-strong px-4 py-10 text-center text-sm text-muted">
            No reservations today yet.
          </p>
        ) : (
          GROUPS.map((group) => {
            const rows = view.reservations.filter(group.match);
            return (
              <div key={group.title} className="flex flex-col gap-1">
                <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {group.title} <span className="tabular-nums text-ink/60">{rows.length}</span>
                </h3>
                {rows.length === 0 ? (
                  <p className="py-2 text-sm text-muted">{group.empty}</p>
                ) : (
                  <ul className="divide-y divide-line overflow-hidden rounded-md border border-line bg-surface shadow-sm">
                    {rows.map((row) => (
                      <ReservationRow
                        key={row.id}
                        row={row}
                        highlighted={highlightId === row.id}
                        pending={pendingId}
                        onAction={onAction}
                        onAdvance={onAdvance}
                        canRefund={role === "manager"}
                        onRefund={refund}
                      />
                    ))}
                  </ul>
                )}
              </div>
            );
          })
        )}
      </section>

      <Modal
        open={confirm !== null}
        title={confirm?.action === "no_show" ? "Mark as no-show?" : "Cancel reservation?"}
        onClose={() => setConfirm(null)}
      >
        {confirm ? (
          <>
            <p className="mb-5 text-sm text-muted">
              <span className="font-medium text-ink">{confirm.reservation.guestName}</span> ({confirm.reservation.reference}),{" "}
              {confirm.reservation.partySize} guests at {confirm.reservation.startLabel} on {confirm.reservation.tableName}.{" "}
              {confirm.action === "no_show"
                ? "The booking will be recorded as a no-show and the table released. Any simulated payment already taken is refunded."
                : "The booking will be cancelled and the table released. Any simulated payment already taken is refunded."}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirm(null)}>
                Go back
              </Button>
              <Button
                variant="danger"
                disabled={pendingId !== null}
                onClick={() => void runAction(confirm.reservation, confirm.action)}
              >
                {confirm.action === "no_show" ? "Mark no-show" : "Cancel reservation"}
              </Button>
            </div>
          </>
        ) : null}
      </Modal>
    </div>
  );
}

const PAY_TONE: Record<PaymentStanding, "free" | "late" | "done"> = {
  paid: "free",
  deposit: "late",
  unpaid: "done",
};

const ORDER_WORD = { placed: "Placed", preparing: "Preparing", served: "Served" };

const ReservationRow = memo(function ReservationRow({
  row,
  highlighted,
  pending,
  onAction,
  onAdvance,
  canRefund,
  onRefund,
}: {
  row: HostReservation;
  highlighted: boolean;
  pending: string | null;
  onAction: (row: HostReservation, action: HostAction) => void;
  onAdvance: (row: HostReservation) => void;
  canRefund: boolean;
  onRefund: (row: HostReservation) => void;
}) {
  const finished = row.status !== "booked" && row.status !== "seated";
  const showPay = row.orderStatus !== null || row.paymentStanding !== "unpaid";
  const commerce = () => (
    <>
      {row.orderStatus ? <Badge tone="seated">{ORDER_WORD[row.orderStatus]}</Badge> : null}
      {showPay ? (
        <Badge tone={PAY_TONE[row.paymentStanding]}>
          {row.paymentStanding === "unpaid" ? "Unpaid" : row.paymentStanding === "deposit" ? "Deposit" : "Paid"}
        </Badge>
      ) : null}
    </>
  );
  return (
    <li
      id={`reservation-${row.id}`}
      tabIndex={-1}
      className={`grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3 py-3 transition-colors duration-500 ease-standard focus:outline-none sm:grid-cols-[4rem_minmax(0,1fr)_3.5rem_3.5rem_8rem_12.5rem] sm:px-4 ${
        highlighted ? "bg-accent-soft" : ""
      } ${finished ? "text-muted" : ""}`}
    >
      <div className="font-semibold tabular-nums">
        {row.startLabel}
        <span className="block text-xs font-normal text-muted">
          <span className="sr-only">until </span>
          <span aria-hidden>–</span>
          {row.endLabel}
        </span>
      </div>
      <div className="min-w-0">
        <p className={`truncate font-medium ${finished ? "" : "text-ink"}`}>{row.guestName}</p>
        <p className="truncate font-mono text-xs text-muted">
          {row.reference}
          {row.phone ? ` · ${row.phone}` : ""}
          {row.source === "walk_in" ? " · walk-in" : ""}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1 sm:hidden">
        <span className="flex flex-wrap justify-end gap-1">
          <ReservationBadge status={row.status} />
          {row.late ? <LateBadge /> : null}
          {commerce()}
        </span>
        <span className="text-xs text-muted">
          {row.partySize} {row.partySize === 1 ? "guest" : "guests"} · <span className="font-semibold text-ink">{row.tableName}</span>
        </span>
      </div>
      <div className="hidden items-center gap-1.5 text-sm sm:flex">
        <Icon name="users" className="size-4 text-muted" />
        <span className="tabular-nums">{row.partySize}</span>
        <span className="sr-only">guests</span>
      </div>
      <div className="hidden text-sm font-semibold sm:block">{row.tableName}</div>
      <div className="hidden flex-wrap gap-1 sm:flex">
        <ReservationBadge status={row.status} />
        {row.late ? <LateBadge /> : null}
        {commerce()}
      </div>
      <div className="col-span-3 flex flex-wrap justify-end gap-1.5 empty:hidden sm:col-span-1">
        {row.actions.map((action) => (
          <Button
            key={action}
            size="sm"
            variant={action === "seat" || action === "complete" ? "primary" : "secondary"}
            disabled={pending !== null}
            onClick={() => onAction(row, action)}
            aria-label={`${ACTION_LABEL[action]} ${row.guestName} ${row.reference}`}
          >
            {pending === row.id ? "…" : ACTION_LABEL[action]}
          </Button>
        ))}
        {canRefund && row.paymentStanding !== "unpaid" ? (
          <Button size="sm" variant="secondary" disabled={pending !== null} onClick={() => onRefund(row)}>
            Refund
          </Button>
        ) : null}
        {row.orderId && (row.status === "booked" || row.status === "seated") ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={pending !== null}
            onClick={() => onAdvance(row)}
            aria-label={
              row.orderStatus === "placed"
                ? `Start preparing the order for ${row.guestName}`
                : `Mark the order served for ${row.guestName}`
            }
          >
            {pending === row.orderId ? "…" : row.orderStatus === "placed" ? "Preparing" : "Served"}
          </Button>
        ) : null}
      </div>
    </li>
  );
});
