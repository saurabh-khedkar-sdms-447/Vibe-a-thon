"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FloorLegend, FloorPlan } from "@/components/FloorPlan";
import { LateBadge, ReservationBadge } from "@/components/ReservationBadge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { requestJson } from "@/lib/api-client";
import type { HostAction, HostReservation, HostView } from "@/lib/reservations";
import type { Reservation } from "@/lib/types";

const REFRESH_MS = 20_000;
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

export function HostDashboard({ initial }: { initial: HostView }) {
  const [view, setView] = useState(initial);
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

  const refresh = useCallback(async () => {
    setRefreshing(true);
    const result = await requestJson<HostView>("/api/host");
    setRefreshing(false);
    if (result.ok) {
      setView(result.data);
      setRefreshError("");
    } else {
      setRefreshError(`Could not refresh the floor: ${result.error}. Showing the last known state.`);
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => {
      clearInterval(timer);
      if (highlightTimer.current) clearTimeout(highlightTimer.current);
    };
  }, [refresh]);

  function showReservation(reservationId: string) {
    const row = document.getElementById(`reservation-${reservationId}`);
    if (!row) return;
    row.scrollIntoView({ behavior: "smooth", block: "center" });
    row.focus({ preventScroll: true });
    setHighlightId(reservationId);
    if (highlightTimer.current) clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlightId(null), HIGHLIGHT_MS);
  }

  async function runAction(reservation: HostReservation, action: HostAction) {
    if (pendingId) return;
    setPendingId(reservation.id);
    setError("");
    setNotice("");
    const result = await requestJson<{ view: HostView }>(`/api/host/reservations/${reservation.id}`, {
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
    setNotice(`${reservation.reference} (${reservation.guestName}) ${ACTION_DONE[action]}.`);
  }

  function onAction(reservation: HostReservation, action: HostAction) {
    if (action === "cancel" || action === "no_show") {
      setConfirm({ reservation, action });
      return;
    }
    void runAction(reservation, action);
  }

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
  ];

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">Floor</h1>
            <p className="mt-1 flex items-center gap-2 text-sm text-muted">
              <span className="relative flex size-2" aria-hidden>
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-free/50 motion-reduce:hidden" />
                <span className="relative inline-flex size-2 rounded-full bg-free" />
              </span>
              {view.dateLabel} · updated {view.nowLabel}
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
                ? "The booking will be recorded as a no-show and the table released."
                : "The booking will be cancelled and the table released."}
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

function ReservationRow({
  row,
  highlighted,
  pending,
  onAction,
}: {
  row: HostReservation;
  highlighted: boolean;
  pending: string | null;
  onAction: (row: HostReservation, action: HostAction) => void;
}) {
  const finished = row.status !== "booked" && row.status !== "seated";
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
        <span className="flex gap-1">
          <ReservationBadge status={row.status} />
          {row.late ? <LateBadge /> : null}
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
      <div className="hidden gap-1 sm:flex">
        <ReservationBadge status={row.status} />
        {row.late ? <LateBadge /> : null}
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
      </div>
    </li>
  );
}
