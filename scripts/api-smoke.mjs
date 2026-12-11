// Route-level checks: status codes and response shapes. Run against a server using a throwaway data dir.
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";

let staffCookie = "";

async function call(path, body) {
  const response = await fetch(`${BASE}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(staffCookie ? { cookie: staffCookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookie = response.headers.get("set-cookie");
  if (setCookie?.startsWith("tableflow_session=")) staffCookie = setCookie.split(";")[0];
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

await check("Auth: host API returns 401 without a session, and a wrong password is rejected", async () => {
  assert.equal((await call("/api/host")).status, 401);
  assert.equal((await call("/api/login", { username: "host", password: "wrong" })).status, 401);
  const login = await call("/api/login", { username: "manager", password: "saffron-manager" });
  assert.equal(login.status, 200);
  assert.equal(login.data.role, "manager");
  assert.ok(staffCookie.startsWith("tableflow_session="));
});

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
    headers: { "Content-Type": "application/json", Origin: "https://evil.example", cookie: staffCookie },
    body: JSON.stringify({ partySize: 2 }),
  });
  assert.equal(res.status, 403);
});

await check("Menu: pre-order totals, invalid dish, and payment retry do not double-charge", async () => {
  const slots = (await call(`/api/slots?date=${tomorrow}&partySize=2`)).data.slots;
  const start = (slots.find((s) => s.label === "13:00") ?? slots[1]).start;
  const body = {
    guestName: "Order Smoke", phone: "9876500088", partySize: 2, start, clientRequestId: "smoke-order",
    lines: [{ itemId: "butter-chicken", quantity: 1 }, { itemId: "garlic-naan", quantity: 1 }],
    payDeposit: true, depositMethod: "card",
  };
  const first = await call("/api/reservations", body);
  assert.equal(first.status, 201);
  assert.equal(first.data.bill.foodPaise, 57_000);
  assert.equal(first.data.bill.paidPaise, 50_000);
  assert.equal(first.data.bill.duePaise, 7_000);
  assert.equal(first.data.bill.standing, "deposit");
  assert.match(first.data.simulatedNote, /simulated/i);
  assert.equal("phone" in first.data.reservation, false);
  const ref = first.data.reservation.reference;

  const replay = await call("/api/reservations", { ...body, lines: [{ itemId: "dal-tadka", quantity: 2 }] });
  assert.equal(replay.status, 200);
  assert.equal(replay.data.bill.foodPaise, 57_000);
  assert.equal(replay.data.bill.paidPaise, 50_000);

  const bad = await call(`/api/table/${ref}/orders`, { lines: [{ itemId: "mango-season", quantity: 1 }], clientRequestId: "bad-mango" });
  assert.equal(bad.status, 400);

  const table = await call(`/api/table/${ref}`);
  assert.equal(table.status, 200);
  assert.equal(table.data.bill.duePaise, 7_000);
  assert.equal("phone" in table.data, false);
  const orderId = table.data.orders[0].id;

  const skip = await call(`/api/host/orders/${orderId}`, { status: "served" });
  assert.equal(skip.status, 409);
  const prep = await call(`/api/host/orders/${orderId}`, { status: "preparing" });
  assert.equal(prep.status, 200);
  assert.equal(prep.data.order.status, "preparing");

  const extra = await call(`/api/table/${ref}/orders`, { lines: [{ itemId: "masala-chai", quantity: 1 }], clientRequestId: "smoke-chai" });
  assert.equal(extra.status, 201);
  assert.equal(extra.data.table.bill.foodPaise, 65_000);
  const extraAgain = await call(`/api/table/${ref}/orders`, { lines: [{ itemId: "gulab-jamun", quantity: 1 }], clientRequestId: "smoke-chai" });
  assert.equal(extraAgain.status, 201);
  assert.equal(extraAgain.data.table.bill.foodPaise, 65_000);

  const pay = await call(`/api/table/${ref}/pay`, { method: "upi", clientRequestId: "smoke-pay" });
  assert.equal(pay.status, 200);
  assert.equal(pay.data.payment.amountPaise, 15_000);
  assert.equal(pay.data.payment.settles, true);
  assert.equal(pay.data.table.bill.duePaise, 0);
  assert.equal(pay.data.table.bill.paidPaise, 65_000);
  assert.match(pay.data.simulatedNote, /simulated/i);
  const payAgain = await call(`/api/table/${ref}/pay`, { method: "card", clientRequestId: "smoke-pay" });
  assert.equal(payAgain.status, 200);
  assert.equal(payAgain.data.payment.method, "upi");
  assert.equal(payAgain.data.payment.amountPaise, 15_000);
  assert.equal(payAgain.data.table.bill.paidPaise, 65_000);
  assert.equal((await call(`/api/table/${ref}/pay`, { method: "card", clientRequestId: "smoke-pay-2" })).status, 409);
});

await check("Live: GET /api/events streams a change within 1 s of a booking, without guest data", async () => {
  const controller = new AbortController();
  const res = await fetch(`${BASE}/api/events`, { signal: controller.signal });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") ?? "", /^text\/event-stream/);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const waitFor = async (pattern, ms) => {
    const deadline = Date.now() + ms;
    while (!pattern.test(buffer)) {
      const left = deadline - Date.now();
      assert.ok(left > 0, `no ${pattern} within ${ms} ms; got ${JSON.stringify(buffer)}`);
      const chunk = await Promise.race([reader.read(), new Promise((r) => setTimeout(() => r({ timeout: true }), left))]);
      if (chunk.timeout) continue;
      assert.ok(!chunk.done, "stream ended early");
      buffer += decoder.decode(chunk.value, { stream: true });
    }
  };
  try {
    await waitFor(/event: hello/, 2000);
    buffer = "";
    const { data: slots } = await call(`/api/slots?date=${tomorrow}&partySize=2`);
    const started = Date.now();
    const booked = await call("/api/reservations", {
      guestName: "Live Check", phone: "9876500077", partySize: 2, start: slots.slots.at(-1).start,
    });
    assert.equal(booked.status, 201);
    await waitFor(/event: change\ndata: .*"reason":"change"/, 1000);
    assert.ok(Date.now() - started < 1000, `event took ${Date.now() - started} ms`);
    assert.ok(!buffer.includes("Live Check") && !buffer.includes("9876500077"), "stream leaked guest data");
  } finally {
    controller.abort();
  }
});

for (const [verdict, name, detail] of results) {
  console.log(`${verdict}  ${name}${detail ? `\n      ${detail}` : ""}`);
}
const failed = results.filter(([v]) => v === "FAIL").length;
console.log(`\n${results.length - failed}/${results.length} route checks passed`);
process.exit(failed ? 1 : 0);
