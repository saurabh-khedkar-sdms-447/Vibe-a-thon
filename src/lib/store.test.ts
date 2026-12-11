import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, describe, it } from "node:test";
import { applyHostAction, createBooking } from "./reservations";
import { zonedTime } from "./time";
import type { Reservation, StoreData } from "./types";

const DAY = "2026-12-11";
const at = (hm: string) => zonedTime(DAY, hm);
const NOW = at("14:00");

const dataDir = mkdtempSync(path.join(tmpdir(), "tableflow-store-"));
process.env.TABLEFLOW_DATA_DIR = dataDir;
const legacy: StoreData = {
  tables: [
    { id: "tbl-a", name: "A2", capacity: 2 },
    { id: "tbl-big", name: "T10", capacity: 10 },
  ],
  reservations: [],
};
writeFileSync(path.join(dataDir, "store.json"), JSON.stringify(legacy));

const { DB_FILE, readStore, transact } = await import("./store");

after(() => rmSync(dataDir, { recursive: true, force: true }));

function booking(partySize: number, phone: string, start = at("19:00")) {
  return (store: StoreData) =>
    createBooking(store, { guestName: "Asha", phone, partySize, start: start.toISOString() }, NOW);
}

function rawReservation(fields: Partial<Reservation>): Reservation {
  return {
    id: `res-raw-${Math.random()}`,
    reference: `TF-R${Math.floor(Math.random() * 1000)}`,
    tableId: "tbl-big",
    partySize: 8,
    start: at("19:30").toISOString(),
    end: at("21:00").toISOString(),
    status: "booked",
    guestName: "Raw",
    phone: "9876500000",
    source: "guest",
    createdAt: NOW.toISOString(),
    ...fields,
  };
}

describe("SQLite store", () => {
  it("migrates on first run and imports a pre-SQLite store.json once", async () => {
    const store = await readStore();
    assert.deepEqual(store.tables, legacy.tables);
    assert.equal(existsSync(path.join(dataDir, "store.json")), false);
    assert.equal(existsSync(path.join(dataDir, "store.json.migrated")), true);
    const db = new DatabaseSync(DB_FILE);
    assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 5);
    db.close();
  });

  it("persists a successful change and writes nothing on a failed one", async () => {
    const ok = await transact(booking(2, "9876511111"));
    assert.ok(ok.ok);
    const refused = await transact(booking(12, "9876522222"));
    assert.equal(refused.ok, false);
    const store = await readStore();
    assert.equal(store.reservations.length, 1);
    assert.equal(store.reservations[0].tableId, "tbl-a");
    assert.equal(store.reservations[0].phone, "9876511111");
    assert.equal(store.reservations[0].seatedAt, undefined);
  });

  it("five simultaneous bookings for the last fitting table give one win and four conflicts", async () => {
    const results = await Promise.all(
      ["9876530001", "9876530002", "9876530003", "9876530004", "9876530005"].map((phone) =>
        transact(booking(10, phone)),
      ),
    );
    assert.equal(results.filter((r) => r.ok).length, 1);
    const losers = results.filter((r) => !r.ok);
    assert.equal(losers.length, 4);
    for (const loser of losers) {
      assert.ok(!loser.ok && loser.code === "conflict");
    }
    const onBig = (await readStore()).reservations.filter((r) => r.tableId === "tbl-big");
    assert.equal(onBig.length, 1);
  });

  it("seating and completing a booked party updates it in place", async () => {
    const id = (await readStore()).reservations.find((r) => r.tableId === "tbl-a")!.id;
    const early = at("18:50");
    const seated = await transact((store) => applyHostAction(store, id, "seat", early));
    assert.ok(seated.ok, seated.ok ? "" : seated.error);
    const row = (await readStore()).reservations.find((r) => r.id === id)!;
    assert.equal(row.status, "seated");
    assert.equal(row.seatedAt, early.toISOString());
    const done = await transact((store) => applyHostAction(store, id, "complete", at("20:00")));
    assert.ok(done.ok);
  });

  it("the database rejects an overlapping booking even if a rule let it through", async () => {
    const before = (await readStore()).reservations.length;
    const sneaky = await transact((store) => ({
      ok: true,
      value: null,
      store: { ...store, reservations: [...store.reservations, rawReservation({})] },
    }));
    assert.equal(sneaky.ok, false);
    assert.ok(!sneaky.ok && sneaky.code === "conflict");
    assert.equal((await readStore()).reservations.length, before);
  });

  it("allows back-to-back turns and overlaps with cancelled bookings", async () => {
    const backToBack = await transact((store) => ({
      ok: true,
      value: null,
      store: {
        ...store,
        reservations: [
          ...store.reservations,
          rawReservation({ start: at("20:30").toISOString(), end: at("22:00").toISOString() }),
          rawReservation({ status: "cancelled" }),
        ],
      },
    }));
    assert.ok(backToBack.ok);
  });

  it("a duplicate booking reference is a conflict", async () => {
    const taken = (await readStore()).reservations[0].reference;
    const duplicate = await transact((store) => ({
      ok: true,
      value: null,
      store: {
        ...store,
        reservations: [...store.reservations, rawReservation({ reference: taken, tableId: "tbl-a", start: at("12:00").toISOString(), end: at("13:30").toISOString() })],
      },
    }));
    assert.ok(!duplicate.ok && duplicate.code === "conflict");
  });

  it("reset-data clears the rows and the next read seeds fresh demo data", async () => {
    execFileSync(process.execPath, ["scripts/reset-data.mjs"], {
      env: { ...process.env, TABLEFLOW_DATA_DIR: dataDir },
      stdio: "ignore",
    });
    const seeded = await readStore();
    assert.equal(seeded.tables.length, 12);
    assert.ok(seeded.reservations.length > 0);
    assert.ok(seeded.reservations.every((r) => r.reference.startsWith("TF-")));
  });
});
