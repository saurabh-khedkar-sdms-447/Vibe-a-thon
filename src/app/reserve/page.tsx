import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { BookingFlow } from "@/components/BookingFlow";
import { parseBookingQuery } from "@/lib/booking-query";
import { RESTAURANT_CONFIG } from "@/lib/config";
import { bookingDateRange, listAvailableSlots, maxPartySize } from "@/lib/reservations";
import { readStore } from "@/lib/store";

const DEFAULT_PARTY = 2;

async function GuestBooking({
  searchParams,
}: {
  searchParams: Promise<{ date?: string | string[]; partySize?: string | string[] }>;
}) {
  const { date, partySize } = await searchParams;
  await connection();
  const store = await readStore();
  const now = new Date();
  const range = bookingDateRange(now);
  const maxParty = maxPartySize(store);
  const chosen = parseBookingQuery({ date, partySize }, range, maxParty, {
    date: range.min,
    partySize: DEFAULT_PARTY,
  });
  const slots = listAvailableSlots(store, { date: chosen.date, partySize: chosen.partySize }, now);
  return (
    <BookingFlow
      minDate={range.min}
      maxDate={range.max}
      maxPartySize={maxParty}
      initialDate={chosen.date}
      initialPartySize={chosen.partySize}
      initialSlots={slots.ok ? slots.value : []}
      initialError={slots.ok ? undefined : slots.error}
      menu={store.menu ?? []}
    />
  );
}

function BookingSkeleton() {
  return (
    <div role="status" aria-label="Checking tables" className="h-[28rem] animate-pulse rounded-md border border-line bg-surface" />
  );
}

export default function ReservePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string | string[]; partySize?: string | string[] }>;
}) {
  const cfg = RESTAURANT_CONFIG;
  return (
    <div className="flex flex-col gap-8">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Reserve a table</h1>
        <p className="mt-2 text-muted">
          Choose a date and party size. We only show times when a table for your party is free for
          the full {cfg.turnTimeMinutes} minutes.
        </p>
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Suspense fallback={<BookingSkeleton />}>
          <GuestBooking searchParams={searchParams} />
        </Suspense>
        <aside className="flex flex-col gap-8 lg:sticky lg:top-20">
          <section aria-labelledby="info-heading" className="border-t border-line pt-6 lg:border-t-0 lg:pt-0">
            <h2 id="info-heading" className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Good to know
            </h2>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted">Open</dt>
              <dd>
                {cfg.openTime}–{cfg.closeTime}
              </dd>
              <dt className="text-muted">Last seating</dt>
              <dd>{cfg.lastSeatingTime}</dd>
              <dt className="text-muted">Table held</dt>
              <dd>{cfg.gracePeriodMinutes} min after your time</dd>
              <dt className="text-muted">Book ahead</dt>
              <dd>Up to {cfg.bookingHorizonDays} days</dd>
            </dl>
            <p className="mt-4 text-sm text-muted">
              Already booked?{" "}
              <Link href="/booking" className="font-medium text-ink underline decoration-line-strong underline-offset-4">
                Find my booking
              </Link>
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
