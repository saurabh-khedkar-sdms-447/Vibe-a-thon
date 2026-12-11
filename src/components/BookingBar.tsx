"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { fieldClass } from "@/components/ui/Input";

type Props = {
  minDate: string;
  maxDate: string;
  maxParty: number;
  defaultDate: string;
};

export function BookingBar({ minDate, maxDate, maxParty, defaultDate }: Props) {
  const router = useRouter();
  const [date, setDate] = useState(defaultDate);
  const [partySize, setPartySize] = useState(2);
  const [pending, setPending] = useState(false);
  const guests = Math.max(maxParty, 1);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    const params = new URLSearchParams({ date, partySize: String(partySize) });
    router.push(`/reserve?${params.toString()}`);
  }

  return (
    <form
      onSubmit={onSubmit}
      aria-label="Find a table"
      className="flex w-full flex-col gap-3 rounded-md border border-line bg-surface p-3 shadow-md sm:flex-row sm:items-end sm:gap-3 sm:p-3"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <label htmlFor="hero-date" className="text-xs font-medium text-muted">
          Date
        </label>
        <input
          id="hero-date"
          name="date"
          type="date"
          required
          min={minDate}
          max={maxDate}
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className={`${fieldClass} border-line-strong`}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5 sm:w-36">
        <label htmlFor="hero-guests" className="text-xs font-medium text-muted">
          Guests
        </label>
        <select
          id="hero-guests"
          name="partySize"
          value={String(partySize)}
          onChange={(event) => setPartySize(Number(event.target.value))}
          className={`${fieldClass} border-line-strong`}
        >
          {Array.from({ length: guests }, (_, index) => {
            const count = index + 1;
            return (
              <option key={count} value={count}>
                {count === 1 ? "1 guest" : `${count} guests`}
              </option>
            );
          })}
        </select>
      </div>
      <Button type="submit" disabled={pending || !date} className="min-h-10 w-full sm:w-auto sm:min-w-36">
        {pending ? "Opening…" : "Find a table"}
      </Button>
    </form>
  );
}
