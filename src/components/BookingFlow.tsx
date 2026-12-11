"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { MenuPicker } from "@/components/MenuPicker";
import { SimulatedNote } from "@/components/SimulatedNote";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { newRequestId, requestJson } from "@/lib/api-client";
import { formatRupees } from "@/lib/bill";
import { useLiveUpdates } from "@/lib/live-client";
import { RESTAURANT_CONFIG } from "@/lib/config";
import { isValidPhone } from "@/lib/phone";
import type { GuestReservation, Slot } from "@/lib/reservations";
import { formatZoned } from "@/lib/time";
import type { Bill } from "@/lib/bill";
import type { MenuItem } from "@/lib/types";

const EVENING_FROM = "17:00";

type Props = {
  minDate: string;
  maxDate: string;
  maxPartySize: number;
  initialDate: string;
  initialPartySize: number;
  initialSlots: Slot[];
  initialError?: string;
  menu: MenuItem[];
};

type SlotsState =
  | { kind: "loading" }
  | { kind: "error"; message: string; retryable: boolean }
  | { kind: "ready"; slots: Slot[] };

export function BookingFlow(props: Props) {
  const [date, setDate] = useState(props.initialDate);
  const [partySize, setPartySize] = useState(props.initialPartySize);
  const [slots, setSlots] = useState<SlotsState>(
    props.initialError
      ? { kind: "error", message: props.initialError, retryable: false }
      : { kind: "ready", slots: props.initialSlots },
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [guestName, setGuestName] = useState("");
  const [phone, setPhone] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; phone?: string; slot?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [confirmed, setConfirmed] = useState<{ reservation: GuestReservation; bill: Bill; simulatedNote: string } | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [payDeposit, setPayDeposit] = useState(false);
  const [depositMethod, setDepositMethod] = useState<"card" | "upi">("card");
  const requestId = useRef<string | null>(null);
  const slotsRequest = useRef(0);

  async function loadSlots(nextDate: string, nextParty: number) {
    const ticket = ++slotsRequest.current;
    setSelected(null);
    setSlots({ kind: "loading" });
    const result = await requestJson<{ slots: Slot[] }>(
      `/api/slots?date=${encodeURIComponent(nextDate)}&partySize=${nextParty}`,
    );
    if (ticket !== slotsRequest.current) {
      return;
    }
    setSlots(
      result.ok
        ? { kind: "ready", slots: result.data.slots }
        : { kind: "error", message: result.error, retryable: result.status === 0 || result.status >= 500 },
    );
  }

  /** Live refresh: no skeleton, ignored if the guest changed date or party meanwhile, keeps the pick if still free. */
  async function refreshSlots() {
    if (!date || slots.kind !== "ready") return;
    const ticket = slotsRequest.current;
    const result = await requestJson<{ slots: Slot[] }>(
      `/api/slots?date=${encodeURIComponent(date)}&partySize=${partySize}`,
    );
    if (!result.ok || ticket !== slotsRequest.current) return;
    const next = result.data.slots;
    setSlots((current) =>
      current.kind === "ready" && JSON.stringify(current.slots) === JSON.stringify(next) ? current : { kind: "ready", slots: next },
    );
    if (selected && !next.some((slot) => slot.start === selected)) {
      setSelected(null);
      setFieldErrors((current) => ({ ...current, slot: "That time was just taken. Pick another time." }));
    }
  }

  useLiveUpdates(() => void refreshSlots(), confirmed === null);

  function clearFieldError(field: keyof typeof fieldErrors) {
    setFieldErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
  }

  function onDateChange(value: string) {
    setDate(value);
    if (value) {
      void loadSlots(value, partySize);
      return;
    }
    slotsRequest.current += 1;
    setSelected(null);
    setSlots({ kind: "error", message: "Choose a date.", retryable: false });
  }

  function onPartyChange(value: number) {
    setPartySize(value);
    void loadSlots(date, value);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    const errors: typeof fieldErrors = {};
    if (!selected) errors.slot = fieldErrors.slot || "Pick a time.";
    if (guestName.trim().length < 2) errors.name = "Enter at least 2 characters.";
    if (!isValidPhone(phone)) errors.phone = "Enter a 10-digit mobile number starting with 6–9.";
    setFieldErrors(errors);
    setSubmitError("");
    if (Object.keys(errors).length > 0) {
      return;
    }

    requestId.current ??= newRequestId();
    setSubmitting(true);
    const lines = Object.entries(quantities)
      .filter(([, quantity]) => quantity > 0)
      .map(([itemId, quantity]) => ({ itemId, quantity }));
    const result = await requestJson<{ reservation: GuestReservation; bill: Bill; simulatedNote: string }>("/api/reservations", {
      method: "POST",
      body: { guestName, phone, partySize, start: selected, clientRequestId: requestId.current, lines, payDeposit, depositMethod },
    });
    setSubmitting(false);

    if (!result.ok) {
      setSubmitError(result.error);
      if (result.status === 409) {
        requestId.current = null;
        void loadSlots(date, partySize);
      }
      return;
    }
    requestId.current = null;
    setConfirmed(result.data);
  }

  function startOver() {
    setConfirmed(null);
    setGuestName("");
    setPhone("");
    setQuantities({});
    setPayDeposit(false);
    setFieldErrors({});
    void loadSlots(date, partySize);
  }

  if (confirmed) {
    return (
      <section
        aria-labelledby="confirmed-heading"
        className="animate-enter overflow-hidden rounded-md border border-line bg-surface shadow-md"
      >
        <div className="flex items-center gap-3 border-b border-line bg-ok-soft px-5 py-4 sm:px-6">
          <span className="flex size-8 items-center justify-center rounded-full bg-ok text-white">
            <Icon name="check" className="size-4" />
          </span>
          <div>
            <h2
              id="confirmed-heading"
              tabIndex={-1}
              ref={(node) => node?.focus()}
              className="text-lg font-semibold tracking-tight text-ok focus:outline-none"
            >
              Your table is booked
            </h2>
            <p className="text-sm text-ok/80">We&apos;ll hold it for {RESTAURANT_CONFIG.gracePeriodMinutes} minutes after your time.</p>
          </div>
        </div>
        <div className="grid gap-6 px-5 py-6 sm:grid-cols-[auto_1fr] sm:px-6">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted">Reference</p>
            <p className="mt-1 font-mono text-3xl font-semibold tracking-[0.12em]" data-testid="booking-reference">
              {confirmed.reservation.reference}
            </p>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm sm:border-l sm:border-line sm:pl-6">
            <dt className="text-muted">When</dt>
            <dd className="font-medium">{confirmed.reservation.whenLabel}</dd>
            <dt className="text-muted">Guests</dt>
            <dd className="font-medium">{confirmed.reservation.partySize}</dd>
            <dt className="text-muted">Name</dt>
            <dd className="font-medium">{confirmed.reservation.guestName}</dd>
            <dt className="text-muted">Food</dt>
            <dd className="font-medium tabular-nums">{formatRupees(confirmed.bill.foodPaise)}</dd>
            <dt className="text-muted">Due</dt>
            <dd className="font-medium tabular-nums">{formatRupees(confirmed.bill.duePaise)}</dd>
          </dl>
        </div>
        <div className="flex flex-col gap-2 border-t border-line px-5 py-4 sm:px-6">
          <SimulatedNote note={confirmed.simulatedNote} />
          <Link
            href={`/t/${confirmed.reservation.reference}`}
            className="text-sm font-medium text-accent underline-offset-2 hover:underline"
          >
            Order and pay at the table
          </Link>
        </div>
        <div className="flex flex-col gap-3 border-t border-line bg-surface-muted px-5 py-4 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>Keep this reference. With your phone number it lets you find or cancel the booking. The table link is what a QR code opens.</p>
          <Button variant="secondary" onClick={startOver}>
            Book another table
          </Button>
        </div>
      </section>
    );
  }

  const partyOptions = Array.from({ length: props.maxPartySize }, (_, i) => ({
    value: String(i + 1),
    label: i === 0 ? "1 guest" : `${i + 1} guests`,
  }));
  const slotGroups =
    slots.kind === "ready"
      ? [
          { name: "Afternoon", slots: slots.slots.filter((slot) => slot.label < EVENING_FROM) },
          { name: "Evening", slots: slots.slots.filter((slot) => slot.label >= EVENING_FROM) },
        ].filter((group) => group.slots.length > 0)
      : [];

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label="Book a table"
      className="divide-y divide-line overflow-hidden rounded-md border border-line bg-surface shadow-sm"
    >
      <Step number={1} title="When">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Date"
            type="date"
            name="date"
            min={props.minDate}
            max={props.maxDate}
            value={date}
            onChange={(event) => onDateChange(event.target.value)}
            required
          />
          <Select
            label="Party size"
            name="partySize"
            value={String(partySize)}
            options={partyOptions}
            onChange={(event) => onPartyChange(Number(event.target.value))}
          />
        </div>
      </Step>

      <Step number={2} title="Time" aside={slots.kind === "ready" && slots.slots.length > 0 ? `${slots.slots.length} times free` : undefined}>
        <fieldset aria-describedby={fieldErrors.slot ? "slot-error" : undefined} className="flex flex-col gap-4">
          <legend className="sr-only">Available times</legend>
          {slots.kind === "loading" ? (
            <div role="status" aria-label="Checking tables" className="flex animate-pulse flex-wrap gap-2">
              {Array.from({ length: 12 }, (_, i) => (
                <span key={i} className="h-10 w-[4.25rem] rounded-md bg-line/70" />
              ))}
            </div>
          ) : null}
          {slots.kind === "error" ? (
            <div className="flex flex-col items-start gap-2">
              <Alert tone="error">{slots.message}</Alert>
              {slots.retryable ? (
                <Button variant="secondary" onClick={() => void loadSlots(date, partySize)} disabled={!date}>
                  <Icon name="refresh" />
                  Try again
                </Button>
              ) : null}
            </div>
          ) : null}
          {slots.kind === "ready" && slots.slots.length === 0 ? (
            <div className="flex items-start gap-3 rounded-md border border-dashed border-line-strong px-4 py-5 text-sm">
              <Icon name="calendar" className="mt-0.5 size-5 text-muted" />
              <div>
                <p className="font-medium">No free tables for {partySize}</p>
                <p className="text-muted">
                  {date === props.minDate
                    ? "Today is fully booked from now on. Try tomorrow or a smaller party."
                    : "This date is fully booked. Try another date or a smaller party."}
                </p>
              </div>
            </div>
          ) : null}
          {slotGroups.map((group) => (
            <div key={group.name} className="flex flex-col gap-2">
              <p className="text-xs font-medium text-muted">{group.name}</p>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-2">
                {group.slots.map((slot) => (
                  <label key={slot.start} className="cursor-pointer">
                    <input
                      type="radio"
                      name="slot"
                      value={slot.start}
                      checked={selected === slot.start}
                      onChange={() => {
                        setSelected(slot.start);
                        clearFieldError("slot");
                      }}
                      className="peer sr-only"
                    />
                    <span className="flex min-h-10 items-center justify-center rounded-md border border-line-strong bg-surface text-sm font-medium tabular-nums shadow-sm transition-colors duration-150 ease-standard hover:border-accent/60 hover:bg-accent-soft peer-checked:border-accent peer-checked:bg-accent peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
                      {slot.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ))}
          {fieldErrors.slot ? (
            <span id="slot-error" className="text-xs font-medium text-bad" role="alert">
              {fieldErrors.slot}
            </span>
          ) : null}
        </fieldset>
      </Step>

      <Step number={3} title="Your details">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Name"
            name="guestName"
            autoComplete="name"
            maxLength={80}
            value={guestName}
            onChange={(event) => {
              setGuestName(event.target.value);
              clearFieldError("name");
            }}
            error={fieldErrors.name}
          />
          <Input
            label="Mobile number"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="98765 43210"
            value={phone}
            onChange={(event) => {
              setPhone(event.target.value);
              clearFieldError("phone");
            }}
            error={fieldErrors.phone}
            hint="10-digit Indian mobile. Used to find or cancel your booking."
          />
        </div>
      </Step>

      {props.menu.length > 0 ? (
        <Step number={4} title="Pre-order" aside="Optional">
          <div className="flex flex-col gap-4">
            <MenuPicker
              menu={props.menu}
              quantities={quantities}
              onChange={(itemId, quantity) => setQuantities((current) => ({ ...current, [itemId]: quantity }))}
            />
            <p className="text-sm text-muted">
              Estimate{" "}
              <span className="font-medium text-ink tabular-nums">
                {formatRupees(
                  props.menu.reduce((sum, item) => sum + item.pricePaise * (quantities[item.id] ?? 0), 0),
                )}
              </span>
              . The bill is calculated on the server.
            </p>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={payDeposit}
                onChange={(event) => setPayDeposit(event.target.checked)}
              />
              <span>
                Pay a {formatRupees(RESTAURANT_CONFIG.depositPaise)} deposit
                <SimulatedNote />
              </span>
            </label>
            {payDeposit ? (
              <fieldset className="flex gap-4 text-sm">
                <legend className="sr-only">Simulated deposit method</legend>
                {(["card", "upi"] as const).map((method) => (
                  <label key={method} className="inline-flex items-center gap-2">
                    <input
                      type="radio"
                      name="depositMethod"
                      value={method}
                      checked={depositMethod === method}
                      onChange={() => setDepositMethod(method)}
                    />
                    {method === "card" ? "Card" : "UPI"}
                  </label>
                ))}
              </fieldset>
            ) : null}
          </div>
        </Step>
      ) : null}

      <div className="flex flex-col gap-3 bg-surface-muted px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-sm text-muted" aria-live="polite">
          {selected ? (
            <>
              <span className="font-medium text-ink">{formatZoned(selected)}</span> · {partySize}{" "}
              {partySize === 1 ? "guest" : "guests"} · {RESTAURANT_CONFIG.turnTimeMinutes} min
            </>
          ) : (
            "Pick a time to continue."
          )}
        </p>
        <Button type="submit" disabled={submitting || slots.kind !== "ready"} className="sm:min-w-40">
          {submitting ? "Confirming…" : "Confirm booking"}
        </Button>
      </div>
      {submitError ? (
        <div className="px-5 py-3 sm:px-6">
          <Alert tone="error">{submitError}</Alert>
        </div>
      ) : null}
    </form>
  );
}

function Step({
  number,
  title,
  aside,
  children,
}: {
  number: number;
  title: string;
  aside?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={`Step ${number}: ${title}`} className="px-5 py-5 sm:px-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id={`step-${number}`} className="flex items-center gap-2.5 text-base font-semibold">
          <span aria-hidden className="flex size-6 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white tabular-nums">
            {number}
          </span>
          <span className="sr-only">Step {number}: </span>
          {title}
        </h2>
        {aside ? <span className="text-xs text-muted tabular-nums">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}
