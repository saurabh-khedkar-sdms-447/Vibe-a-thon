import { isDateKey } from "./time";

export type BookingQuery = {
  date: string;
  partySize: number;
};

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

/** Accept only a date inside the booking window and a party the floor can seat. */
export function parseBookingQuery(
  input: { date?: string | string[]; partySize?: string | string[] },
  range: { min: string; max: string },
  maxParty: number,
  defaults: BookingQuery,
): BookingQuery {
  const rawDate = firstValue(input.date);
  const date =
    rawDate && isDateKey(rawDate) && rawDate >= range.min && rawDate <= range.max ? rawDate : defaults.date;

  const rawParty = firstValue(input.partySize);
  const parsed = rawParty === undefined ? Number.NaN : Number(rawParty);
  const partySize =
    Number.isInteger(parsed) && parsed >= 1 && parsed <= Math.max(maxParty, 1) ? parsed : defaults.partySize;

  return { date, partySize };
}
