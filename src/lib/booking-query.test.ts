import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseBookingQuery } from "./booking-query";

const range = { min: "2026-12-11", max: "2027-01-10" };
const defaults = { date: "2026-12-11", partySize: 2 };

describe("booking query", () => {
  it("keeps a date and party size that the booking form can use", () => {
    assert.deepEqual(parseBookingQuery({ date: "2026-12-14", partySize: "4" }, range, 8, defaults), {
      date: "2026-12-14",
      partySize: 4,
    });
  });

  it("falls back when the date or party is missing, past, or too large", () => {
    assert.deepEqual(parseBookingQuery({}, range, 8, defaults), defaults);
    assert.deepEqual(parseBookingQuery({ date: "2026-12-01", partySize: "2" }, range, 8, defaults), defaults);
    assert.deepEqual(parseBookingQuery({ date: "2026-12-14", partySize: "20" }, range, 8, defaults), {
      date: "2026-12-14",
      partySize: 2,
    });
    assert.deepEqual(parseBookingQuery({ date: "not-a-date", partySize: "1.5" }, range, 8, defaults), defaults);
  });

  it("uses the first value when a query key is repeated", () => {
    assert.deepEqual(parseBookingQuery({ date: ["2026-12-12", "2026-12-13"], partySize: ["3", "6"] }, range, 8, defaults), {
      date: "2026-12-12",
      partySize: 3,
    });
  });
});
