// Route-level checks: status codes and response shapes. Run against a server using a throwaway data dir.
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";

async function call(path, body) {
  const response = await fetch(`${BASE}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push(["PASS", name]);
  } catch (error) {
    results.push(["FAIL", name, error.message]);
  }
}

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

let slot;
let reference;
const phone = "9876500001";

await check("Part 1: GET /api/slots returns only available slots", async () => {
  const { status, data } = await call(`/api/slots?date=${tomorrow}&partySize=4`);
  assert.equal(status, 200);
  assert.ok(Array.isArray(data.slots) && data.slots.length > 0);
  assert.ok(typeof data.slots[0].start === "string" && typeof data.slots[0].label === "string");
  slot = data.slots.find((s) => s.label === "19:00") ?? data.slots[0];
});

await check("Part 1: slots reject past date and oversized party (400)", async () => {
  assert.equal((await call(`/api/slots?date=2020-01-01&partySize=2`)).status, 400);
  assert.equal((await call(`/api/slots?date=${tomorrow}&partySize=40`)).status, 400);
});

await check("Part 1: POST /api/reservations books and returns a reference (201)", async () => {
  const { status, data } = await call("/api/reservations", {
    guestName: "Smoke Test", phone, partySize: 4, start: slot.start, clientRequestId: "smoke-1",
  });
  assert.equal(status, 201);
  assert.match(data.reservation.reference, /^TF-[A-Z0-9]{4}$/);
  assert.equal(data.reservation.status, "booked");
  assert.equal("phone" in data.reservation, false);
  reference = data.reservation.reference;
});

await check("Part 1: double submit returns the same booking (200, duplicate)", async () => {
  const { status, data } = await call("/api/reservations", {
    guestName: "Smoke Test", phone, partySize: 4, start: slot.start, clientRequestId: "smoke-1",
  });
  assert.equal(status, 200);
  assert.equal(data.duplicate, true);
  assert.equal(data.reservation.reference, reference);
});

await check("Part 1: bad phone (400) and wrong content type (415)", async () => {
  assert.equal((await call("/api/reservations", { guestName: "X Y", phone: "123", partySize: 2, start: slot.start })).status, 400);
  const res = await fetch(`${BASE}/api/reservations`, { method: "POST", body: "x" });
  assert.equal(res.status, 415);
});

await check("Part 1: lookup needs reference + matching phone (404 / 200)", async () => {
  assert.equal((await call("/api/reservations/lookup", { reference, phone: "9000000000" })).status, 404);
  const { status, data } = await call("/api/reservations/lookup", { reference, phone });
  assert.equal(status, 200);
  assert.equal(data.reservation.canCancel, true);
});

await check("Part 3: filling every 4+ table at one slot makes the slot disappear, then 409", async () => {
  const hostBefore = (await call("/api/host")).data;
  const fitting = hostBefore.floor.filter((t) => t.capacity >= 4).length;
  for (let i = 1; i < fitting; i += 1) {
    const r = await call("/api/reservations", {
      guestName: `Filler ${i}`, phone: `98765${String(10000 + i).slice(-5)}`, partySize: 4, start: slot.start,
    });
    assert.equal(r.status, 201, `filler ${i}: ${JSON.stringify(r.data)}`);
  }
  const extra = await call("/api/reservations", { guestName: "One too many", phone: "9876599999", partySize: 4, start: slot.start });
  assert.equal(extra.status, 409);
  const slots = (await call(`/api/slots?date=${tomorrow}&partySize=4`)).data.slots;
  assert.equal(slots.some((s) => s.start === slot.start), false);
});

await check("Part 3: 5 simultaneous bookings for the only 10-seat table -> exactly one wins", async () => {
  const bigSlot = (await call(`/api/slots?date=${tomorrow}&partySize=10`)).data.slots.at(-1);
  const responses = await Promise.all(
    Array.from({ length: 5 }, (_, i) =>
      call("/api/reservations", { guestName: `Race ${i}`, phone: `97000000${10 + i}`, partySize: 10, start: bigSlot.start }),
    ),
  );
  const statuses = responses.map((r) => r.status).sort();
  assert.deepEqual(statuses, [201, 409, 409, 409, 409]);
});

await check("Part 1: guest cancel frees the slot again", async () => {
  const { status, data } = await call("/api/reservations/cancel", { reference, phone });
  assert.equal(status, 200);
  assert.equal(data.reservation.status, "cancelled");
  const slots = (await call(`/api/slots?date=${tomorrow}&partySize=4`)).data.slots;
  assert.equal(slots.some((s) => s.start === slot.start), true);
});

let walkInId;
await check("Part 2: GET /api/host returns floor + today's reservations", async () => {
  const { status, data } = await call("/api/host");
  assert.equal(status, 200);
  assert.equal(data.floor.length, 12);
  for (const t of data.floor) assert.ok(["free", "reserved", "seated", "done"].includes(t.status));
  assert.ok(Array.isArray(data.reservations));
});

await check("Part 2+3: walk-in seats on the smallest free table (201) or explains hours (400)", async () => {
  const { status, data } = await call("/api/host/walk-ins", { partySize: 3, guestName: "Smoke walk-in" });
  assert.ok(status === 201 || status === 400, `status ${status}: ${JSON.stringify(data)}`);
  if (status === 201) {
    assert.equal(data.reservation.status, "seated");
    assert.ok(data.view.floor.find((t) => t.name === data.tableName && t.status === "seated"));
    walkInId = data.reservation.id;
  }
});

await check("Part 2+3: walk-in when the only fitting table is taken -> 409 with the next free time", async () => {
  const first = await call("/api/host/walk-ins", { partySize: 10, guestName: "Big walk-in" });
  if (first.status === 400) return;
  assert.equal(first.status, 201, JSON.stringify(first.data));
  const second = await call("/api/host/walk-ins", { partySize: 10, guestName: "Second big walk-in" });
  assert.equal(second.status, 409);
  assert.match(second.data.error, /Next free: T12 at \d{2}:\d{2}\.|before last seating/);
});

await check("Part 2: complete a seated party -> table shows done", async () => {
  if (!walkInId) return;
  const { status, data } = await call(`/api/host/reservations/${walkInId}`, { action: "complete" });
  assert.equal(status, 200);
  assert.equal(data.reservation.status, "completed");
  assert.ok(data.view.floor.some((t) => t.status === "done"));
});

await check("Part 2: invalid action (400), unknown id (404), disallowed action (409)", async () => {
  assert.equal((await call(`/api/host/reservations/res-01`, { action: "explode" })).status, 400);
  assert.equal((await call(`/api/host/reservations/nope`, { action: "seat" })).status, 404);
  assert.equal((await call(`/api/host/reservations/res-01`, { action: "seat" })).status, 409);
});

await check("Security: cross-site POST is rejected (403)", async () => {
  const res = await fetch(`${BASE}/api/host/walk-ins`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
    body: JSON.stringify({ partySize: 2 }),
  });
  assert.equal(res.status, 403);
});

for (const [verdict, name, detail] of results) {
  console.log(`${verdict}  ${name}${detail ? `\n      ${detail}` : ""}`);
}
const failed = results.filter(([v]) => v === "FAIL").length;
console.log(`\n${results.length - failed}/${results.length} route checks passed`);
process.exit(failed ? 1 : 0);
