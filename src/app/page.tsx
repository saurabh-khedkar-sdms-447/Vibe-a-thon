import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { BookingBar } from "@/components/BookingBar";
import { HeroStill } from "@/components/HeroStill";
import { formatRupees } from "@/lib/bill";
import { RESTAURANT_CONFIG as CFG } from "@/lib/config";
import { todaysHours } from "@/lib/hours";
import { bookingDateRange, listAvailableSlots, maxPartySize } from "@/lib/reservations";
import { readStore } from "@/lib/store";
import type { MenuItem } from "@/lib/types";

function groupMenu(menu: MenuItem[]): Array<{ category: string; items: MenuItem[] }> {
  const groups: Array<{ category: string; items: MenuItem[] }> = [];
  for (const item of menu) {
    const group = groups.find((entry) => entry.category === item.category);
    if (group) group.items.push(item);
    else groups.push({ category: item.category, items: [item] });
  }
  return groups.map((group) => ({
    category: group.category,
    items: group.items.slice(0, 3),
  }));
}

async function Landing() {
  await connection();
  const store = await readStore();
  const now = new Date();
  const hours = todaysHours(now);
  const range = bookingDateRange(now);
  const maxParty = maxPartySize(store);
  const todaySlots = listAvailableSlots(store, { date: range.min, partySize: Math.min(2, Math.max(maxParty, 1)) }, now);
  const slots = todaySlots.ok ? todaySlots.value : [];
  const menu = store.menu ?? [];
  const groups = groupMenu(menu);

  return (
    <div className="flex flex-col bg-bg">
      <section className="border-b border-line">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[minmax(0,1.15fr)_minmax(16rem,22rem)] lg:gap-16 lg:py-20">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-accent">{CFG.city}</p>
            <h1 className="font-display mt-4 max-w-xl text-[2.5rem] leading-[1.08] tracking-tight text-ink sm:text-5xl lg:text-[3.75rem]">
              A table held for the whole sitting.
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-muted sm:text-lg">
              {CFG.tagline} We show a time only when a table for your party is free.
            </p>
            <div className="mt-8 max-w-xl">
              <BookingBar minDate={range.min} maxDate={range.max} maxParty={maxParty} defaultDate={range.min} />
            </div>
          </div>
          <HeroStill />
        </div>
      </section>

      <section aria-labelledby="availability-heading" className="reveal border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-12 sm:px-8 md:flex-row md:items-end md:justify-between">
          <div className="max-w-lg">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted">Today</p>
            <h2 id="availability-heading" className="font-display mt-2 text-3xl tracking-tight">
              {hours.openNow ? "Tables still open today" : "Service is closed now"}
            </h2>
            <p className="mt-3 text-muted">
              {todaySlots.ok
                ? slots.length === 0
                  ? "No table for two is free for the rest of today. Choose another date to see later sittings."
                  : `${slots.length} ${slots.length === 1 ? "time" : "times"} free for two guests, starting from the next sitting.`
                : todaySlots.error}
            </p>
          </div>
          {slots.length > 0 ? (
            <ul className="flex flex-wrap gap-2 md:max-w-md md:justify-end">
              {slots.slice(0, 6).map((slot) => (
                <li key={slot.start}>
                  <Link
                    href={`/reserve?date=${encodeURIComponent(range.min)}&partySize=2`}
                    className="inline-flex min-h-10 items-center rounded-md border border-line-strong bg-bg px-3 text-sm tabular-nums text-ink shadow-sm hover:border-accent"
                  >
                    {slot.label}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Link href="/reserve" className="text-sm font-medium text-accent underline-offset-4 hover:underline">
              See later dates
            </Link>
          )}
        </div>
      </section>

      <section id="menu" aria-labelledby="menu-heading" className="reveal scroll-mt-24">
        <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted">Kitchen</p>
              <h2 id="menu-heading" className="font-display mt-2 text-3xl tracking-tight sm:text-4xl">
                From the menu
              </h2>
            </div>
            <p className="flex items-center gap-4 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <DietMark veg /> Vegetarian
              </span>
              <span className="inline-flex items-center gap-1.5">
                <DietMark veg={false} /> Non-vegetarian
              </span>
            </p>
          </div>
          {groups.length === 0 ? (
            <p className="mt-8 text-sm text-muted">The menu is being set. Please check back shortly.</p>
          ) : (
            <div className="mt-10 grid gap-x-16 gap-y-12 md:grid-cols-2">
              {groups.map((group) => (
                <div key={group.category}>
                  <h3 className="font-display text-xl tracking-tight text-ink">{group.category}</h3>
                  <ul className="mt-4">
                    {group.items.map((item) => (
                      <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 border-b border-line py-3.5">
                        <DietMark veg={item.diet === "veg"} />
                        <div className="min-w-0">
                          <p className="font-medium leading-snug">
                            {item.name}
                            {item.available ? null : <span className="ml-2 text-xs font-medium text-muted">Unavailable</span>}
                          </p>
                          <p className="mt-0.5 text-sm text-muted">{item.description}</p>
                        </div>
                        <p className="pt-0.5 text-sm tabular-nums text-ink">{formatRupees(item.pricePaise)}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="how-heading" className="reveal border-y border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted">The visit</p>
          <h2 id="how-heading" className="font-display mt-2 text-3xl tracking-tight sm:text-4xl">
            How it works
          </h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
            {[
              { n: "01", title: "Book", body: "Choose a date and party size. We hold the smallest table that stays free for the full sitting." },
              { n: "02", title: "Pre-order", body: "Add dishes while you book, if you wish. The kitchen sees the order when your table is seated." },
              { n: "03", title: "Pay online", body: "Settle a deposit or the bill by card or UPI. Payment is simulated and no money is charged." },
            ].map((step) => (
              <li key={step.n} className="border-t border-line pt-5">
                <p className="text-xs font-medium tracking-[0.16em] text-accent">{step.n}</p>
                <h3 className="font-display mt-3 text-2xl tracking-tight">{step.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="hours" aria-labelledby="hours-heading" className="reveal scroll-mt-24">
        <div className="mx-auto grid w-full max-w-6xl gap-12 px-5 py-16 sm:px-8 sm:py-20 md:grid-cols-2 md:gap-16">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted">Hours</p>
            <h2 id="hours-heading" className="font-display mt-2 text-3xl tracking-tight sm:text-4xl">
              {hours.weekday}
            </h2>
            <p className="font-display mt-6 text-4xl tracking-tight tabular-nums">
              {hours.openTime}–{hours.closeTime}
            </p>
            <p className="mt-3 text-muted">Last seating {hours.lastSeatingTime}</p>
            <p className="mt-4 text-sm font-medium">{hours.openNow ? "Open now" : "Closed now"}</p>
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-muted">
              The same hours every day. A table is held for {CFG.gracePeriodMinutes} minutes after the booked time.
            </p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted">Find us</p>
            <h2 className="font-display mt-2 text-3xl tracking-tight sm:text-4xl">{CFG.address}</h2>
            <p className="mt-6 text-lg text-ink">{CFG.city}</p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">{CFG.neighbourhood}</p>
            <Link
              href="/reserve"
              className="mt-8 inline-flex min-h-11 items-center justify-center rounded-md bg-accent px-5 text-sm font-medium text-white shadow-sm hover:bg-accent-hover"
            >
              Reserve a table
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-10 text-sm text-muted sm:flex-row sm:items-end sm:justify-between sm:px-8">
          <div>
            <p className="font-display text-lg text-ink">{CFG.name}</p>
            <p className="mt-2">
              {CFG.address}, {CFG.city}
            </p>
            <p className="mt-1">
              Open {CFG.openTime}–{CFG.closeTime} · Last seating {CFG.lastSeatingTime}
            </p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/reserve" className="hover:text-ink">
              Reserve
            </Link>
            <Link href="/booking" className="hover:text-ink">
              Find booking
            </Link>
            <Link href="/login" className="hover:text-ink">
              Staff
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function DietMark({ veg }: { veg: boolean }) {
  return (
    <span
      className={`mt-1 inline-flex size-3.5 shrink-0 items-center justify-center rounded-sm border ${veg ? "border-free" : "border-bad"}`}
      title={veg ? "Vegetarian" : "Non-vegetarian"}
    >
      <span className={`size-1.5 rounded-full ${veg ? "bg-free" : "bg-bad"}`} />
      <span className="sr-only">{veg ? "Vegetarian" : "Non-vegetarian"}</span>
    </span>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div role="status" aria-label="Loading the restaurant" className="mx-auto h-80 w-full max-w-6xl animate-pulse px-5 py-12" />
      }
    >
      <Landing />
    </Suspense>
  );
}
