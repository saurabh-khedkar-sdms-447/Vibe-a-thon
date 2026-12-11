import { memo } from "react";
import { TABLE_STATUS_LABEL } from "@/components/ReservationBadge";
import { FLOOR_ZONES } from "@/lib/config";
import type { FloorTable } from "@/lib/reservations";
import type { DerivedTableStatus } from "@/lib/types";

const STATUS_STYLE: Record<DerivedTableStatus, { top: string; chair: string; text: string }> = {
  free: { top: "bg-free-soft border-free-line", chair: "bg-free", text: "text-free" },
  reserved: { top: "bg-reserved-soft border-reserved-line", chair: "bg-reserved", text: "text-reserved" },
  seated: { top: "bg-seated-soft border-seated-line", chair: "bg-seated", text: "text-seated" },
  done: { top: "bg-done-soft border-done-line hatch", chair: "bg-done", text: "text-done" },
};

const WIDTH: Record<number, string> = {
  2: "w-24 sm:w-28",
  4: "w-24 sm:w-32",
  6: "w-[9.5rem] sm:w-40",
  8: "w-[9.5rem] sm:w-48",
  10: "w-[9.5rem] sm:w-56",
};

function widthFor(capacity: number) {
  const key = [2, 4, 6, 8, 10].find((size) => capacity <= size) ?? 10;
  return WIDTH[key];
}

/** One mark per seat; seats taken by the party are filled, empty seats are outlined. */
function Chairs({ count, filled, tone }: { count: number; filled: number; tone: string }) {
  return (
    <div aria-hidden className="flex justify-center gap-1.5 px-3">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={`h-1.5 w-4 rounded-full border transition-colors duration-300 ease-standard ${
            i < filled ? `${tone} border-transparent` : "border-line-strong bg-surface"
          }`}
        />
      ))}
    </div>
  );
}

const PlanTable = memo(function PlanTable({ table, onSelect }: { table: FloorTable; onSelect: (reservationId: string) => void }) {
  const style = STATUS_STYLE[table.status];
  const label = `${table.name}, ${table.capacity} seats, ${TABLE_STATUS_LABEL[table.status]}${table.late ? ", guest is late" : ""}. ${table.detail}${table.commerceLabel ? `. ${table.commerceLabel}` : ""}.`;
  const topSeats = Math.ceil(table.capacity / 2);
  const party = table.status === "seated" || table.status === "reserved" ? (table.partySize ?? 0) : 0;
  const body = (
    <>
      <Chairs count={topSeats} filled={Math.min(party, topSeats)} tone={style.chair} />
      <div
        className={`relative flex h-[5.4rem] flex-col justify-between rounded-md border px-2 py-1.5 text-left transition-colors duration-300 ease-standard ${style.top} ${
          table.late ? "ring-2 ring-late ring-offset-1 ring-offset-surface" : ""
        }`}
      >
        <div className="flex items-baseline justify-between gap-1">
          <span className="text-sm font-semibold text-ink">{table.name}</span>
          <span className={`text-[10px] font-semibold uppercase sm:text-[11px] sm:tracking-wide ${table.late ? "text-late" : style.text}`}>
            {table.late ? "Late" : TABLE_STATUS_LABEL[table.status]}
          </span>
        </div>
        <div className="min-w-0 text-[11px] leading-tight">
          <p className="truncate font-medium text-ink tabular-nums">{table.timeLabel ?? `${table.capacity} seats`}</p>
          {table.guestName ? <p className="truncate text-muted">{table.guestName}</p> : null}
          {table.commerceLabel ? <p className="truncate font-medium text-ink">{table.commerceLabel}</p> : null}
        </div>
      </div>
      <Chairs count={table.capacity - topSeats} filled={Math.max(0, party - topSeats)} tone={style.chair} />
    </>
  );

  const shell = `group flex shrink-0 flex-col gap-1 rounded-md p-1 ${widthFor(table.capacity)}`;
  return (
    <li>
      {table.reservationId ? (
        <button
          type="button"
          aria-label={`${label} Show in list.`}
          onClick={() => onSelect(table.reservationId as string)}
          className={`${shell} transition-transform duration-150 ease-standard hover:-translate-y-0.5`}
        >
          {body}
        </button>
      ) : (
        <div role="img" aria-label={label} className={shell}>
          {body}
        </div>
      )}
    </li>
  );
});

export const FloorPlan = memo(function FloorPlan({ floor, onSelect }: { floor: FloorTable[]; onSelect: (reservationId: string) => void }) {
  const byId = new Map(floor.map((table) => [table.id, table]));
  const placed = new Set(FLOOR_ZONES.flatMap((zone) => zone.tableIds));
  const zones = [
    ...FLOOR_ZONES.map((zone) => ({
      name: zone.name,
      tables: zone.tableIds.map((id) => byId.get(id)).filter((t): t is FloorTable => t !== undefined),
    })),
    { name: "Other tables", tables: floor.filter((table) => !placed.has(table.id)) },
  ].filter((zone) => zone.tables.length > 0);

  if (zones.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-line-strong px-4 py-10 text-center text-sm text-muted">
        No tables are set up yet.
      </p>
    );
  }

  return (
    <div className="grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-[auto_minmax(0,1fr)]">
      {zones.map((zone, index) => (
        <section
          key={zone.name}
          aria-label={zone.name}
          className={`bg-surface bg-[radial-gradient(circle,rgb(26_23_20/0.06)_1px,transparent_1px)] bg-[length:16px_16px] p-3 sm:p-4 ${
            index > 1 ? "sm:col-span-2" : ""
          }`}
        >
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{zone.name}</h3>
          <ul
            className={`flex flex-wrap gap-x-2 gap-y-3 ${
              index === 0 && zones.length > 1 ? "sm:flex-col sm:flex-nowrap" : ""
            }`}
          >
            {zone.tables.map((table) => (
              <PlanTable key={table.id} table={table} onSelect={onSelect} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
});

export function FloorLegend({ floor }: { floor: FloorTable[] }) {
  const statuses: DerivedTableStatus[] = ["free", "reserved", "seated", "done"];
  const late = floor.filter((table) => table.late).length;
  return (
    <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      {statuses.map((status) => (
        <div key={status} className="flex items-center gap-2">
          <dt className="flex items-center gap-2 text-muted">
            <span aria-hidden className={`size-2.5 rounded-sm border ${STATUS_STYLE[status].top}`} />
            {TABLE_STATUS_LABEL[status]}
          </dt>
          <dd className="font-semibold tabular-nums">{floor.filter((t) => t.status === status).length}</dd>
        </div>
      ))}
      {late > 0 ? (
        <div className="flex items-center gap-2">
          <dt className="flex items-center gap-2 text-late">
            <span aria-hidden className="size-2.5 rounded-sm ring-2 ring-late" />
            Late
          </dt>
          <dd className="font-semibold tabular-nums text-late">{late}</dd>
        </div>
      ) : null}
      <div className="flex items-center gap-2 text-xs text-muted sm:ml-auto">
        <dt className="sr-only">Seats</dt>
        <dd className="flex items-center gap-1.5">
          <span aria-hidden className="h-1.5 w-4 rounded-full bg-ink/70" /> guest
          <span aria-hidden className="ml-2 h-1.5 w-4 rounded-full border border-line-strong bg-surface" /> empty seat
        </dd>
      </div>
    </dl>
  );
}
