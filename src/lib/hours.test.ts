import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { todaysHours } from "./hours";
import { zonedTime } from "./time";

describe("today's hours", () => {
  it("is open during service and closed before opening", () => {
    const lunch = todaysHours(zonedTime("2026-12-11", "13:00"));
    assert.equal(lunch.weekday, "Friday");
    assert.equal(lunch.openTime, "11:00");
    assert.equal(lunch.closeTime, "22:30");
    assert.equal(lunch.lastSeatingTime, "21:00");
    assert.equal(lunch.openNow, true);
    assert.equal(todaysHours(zonedTime("2026-12-11", "10:59")).openNow, false);
    assert.equal(todaysHours(zonedTime("2026-12-11", "11:00")).openNow, true);
    assert.equal(todaysHours(zonedTime("2026-12-11", "22:30")).openNow, false);
  });
});
