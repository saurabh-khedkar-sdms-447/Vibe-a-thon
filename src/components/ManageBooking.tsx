"use client";

import { useEffect, useRef, useState } from "react";
import { LiveIndicator } from "@/components/LiveIndicator";
import { ReservationBadge } from "@/components/ReservationBadge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { requestJson } from "@/lib/api-client";
import { formatRupees } from "@/lib/bill";
import { SimulatedNote } from "@/components/SimulatedNote";
import { useLiveUpdates } from "@/lib/live-client";
import type { GuestReservation } from "@/lib/reservations";

export function ManageBooking() {
  const [reference, setReference] = useState("");
  const [phone, setPhone] = useState("");
  const [found, setFound] = useState<GuestReservation | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  /** Reference and phone of the booking on screen; live updates re-check it with the same lookup. */
  const lookupKey = useRef<{ reference: string; phone: string } | null>(null);
  const checking = useRef(false);
  const foundRef = useRef(found);
  useEffect(() => {
    foundRef.current = found;
  });

  async function recheck() {
    const key = lookupKey.current;
    if (!key || checking.current) return;
    checking.current = true;
    const result = await requestJson<{ reservation: GuestReservation }>("/api/reservations/lookup", {
      method: "POST",
      body: key,
    });
    checking.current = false;
    if (!result.ok || lookupKey.current !== key) return;
    const next = result.data.reservation;
    const current = foundRef.current;
    if (!current || JSON.stringify(current) === JSON.stringify(next)) return;
    if (current.status !== next.status) setNotice(`Booking ${next.reference} was updated.`);
    setFound(next);
  }

  const liveStatus = useLiveUpdates(() => void recheck(), found !== null);

  async function lookUp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    setFound(null);
    lookupKey.current = null;
    if (!reference.trim() || !phone.trim()) {
      setError("Enter both the reference and the phone number used to book.");
      return;
    }
    setBusy(true);
    const result = await requestJson<{ reservation: GuestReservation }>("/api/reservations/lookup", {
      method: "POST",
      body: { reference, phone },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    lookupKey.current = { reference, phone };
    setFound(result.data.reservation);
  }

  async function cancel() {
    if (busy) return;
    setBusy(true);
    const result = await requestJson<{ reservation: GuestReservation; refundedPaise: number }>("/api/reservations/cancel", {
      method: "POST",
      body: { reference, phone },
    });
    setBusy(false);
    setConfirmOpen(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setFound(result.data.reservation);
    const refunded = result.data.refundedPaise ?? 0;
    setNotice(
      refunded > 0
        ? `Booking ${result.data.reservation.reference} is cancelled. ${formatRupees(refunded)} will be refunded.`
        : `Booking ${result.data.reservation.reference} is cancelled.`,
    );
  }

  return (
    <section aria-labelledby="manage-heading" className="flex flex-col gap-4">
      <div>
        <h2 id="manage-heading" className="text-base font-semibold">
          Find or cancel a booking
        </h2>
        <p className="mt-0.5 text-sm text-muted">Use the reference and phone number from your booking.</p>
      </div>
      <form onSubmit={lookUp} noValidate className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        <Input
          label="Reference"
          name="reference"
          placeholder="TF-4K2M"
          autoCapitalize="characters"
          spellCheck={false}
          className="font-mono uppercase placeholder:normal-case"
          value={reference}
          onChange={(e) => setReference(e.target.value)}
        />
        <Input label="Mobile number" name="lookupPhone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={busy} className="sm:col-span-2 lg:col-span-1">
          {busy && !confirmOpen ? "Looking up…" : "Find booking"}
        </Button>
      </form>
      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {found ? (
        <div className="flex animate-enter flex-col gap-3 rounded-md border border-line bg-surface p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono font-semibold tracking-wider">{found.reference}</span>
            <span className="flex items-center gap-2">
              <LiveIndicator status={liveStatus} />
              <ReservationBadge status={found.status} />
            </span>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted">When</dt>
            <dd className="font-medium">{found.whenLabel}</dd>
            <dt className="text-muted">Guests</dt>
            <dd className="font-medium">{found.partySize}</dd>
            <dt className="text-muted">Name</dt>
            <dd className="font-medium">{found.guestName}</dd>
          </dl>
          {found.canCancel ? (
            <Button variant="secondary" className="text-bad hover:border-bad/40 hover:bg-bad-soft" onClick={() => setConfirmOpen(true)}>
              Cancel booking
            </Button>
          ) : (
            <p className="text-xs text-muted">This booking can no longer be changed online.</p>
          )}
        </div>
      ) : null}
      <Modal open={confirmOpen} title="Cancel this booking?" onClose={() => setConfirmOpen(false)}>
        <p className="mb-5 text-sm text-muted">
          {found ? `Booking ${found.reference} for ${found.whenLabel} will be cancelled and the table released. Any simulated payment already taken is refunded. This cannot be undone.` : null}
          <SimulatedNote />
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
            Keep booking
          </Button>
          <Button variant="danger" onClick={cancel} disabled={busy}>
            {busy ? "Cancelling…" : "Yes, cancel booking"}
          </Button>
        </div>
      </Modal>
    </section>
  );
}
