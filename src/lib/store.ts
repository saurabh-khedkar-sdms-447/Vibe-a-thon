import { existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { publish } from "./live-bus";
import { seedStaff } from "./auth-seed";
import { MENU_ITEMS } from "./menu";
import type { Outcome } from "./reservations";
import { createSeedData } from "./seed";
import type { MenuItem, Order, Payment, Reservation, StoreData, TableRecord } from "./types";

const DATA_DIR = process.env.TABLEFLOW_DATA_DIR
  ? path.resolve(process.env.TABLEFLOW_DATA_DIR)
  : path.join(process.cwd(), "data");
export const DB_FILE = path.join(DATA_DIR, "tableflow.db");
const LEGACY_FILE = path.join(DATA_DIR, "store.json");

/** Ordered migrations; PRAGMA user_version records how many have run. */
const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE tables (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    capacity INTEGER NOT NULL CHECK (capacity > 0),
    position INTEGER NOT NULL
  );
  CREATE TABLE reservations (
    id TEXT PRIMARY KEY,
    reference TEXT NOT NULL UNIQUE,
    table_id TEXT NOT NULL REFERENCES tables(id),
    party_size INTEGER NOT NULL CHECK (party_size > 0),
    start TEXT NOT NULL,
    "end" TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('booked', 'seated', 'completed', 'cancelled', 'no_show')),
    guest_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('guest', 'walk_in')),
    client_request_id TEXT UNIQUE,
    seated_at TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL,
    CHECK (start < "end")
  );
  CREATE INDEX reservations_table_time ON reservations (table_id, start);
  CREATE TRIGGER reservations_no_overlap_insert
  BEFORE INSERT ON reservations
  WHEN NEW.status IN ('booked', 'seated')
  BEGIN
    SELECT RAISE(ABORT, 'table_conflict') WHERE EXISTS (
      SELECT 1 FROM reservations r
      WHERE r.table_id = NEW.table_id AND r.status IN ('booked', 'seated')
        AND r.start < NEW."end" AND NEW.start < r."end"
    );
  END;
  CREATE TRIGGER reservations_no_overlap_update
  BEFORE UPDATE OF table_id, start, "end", status ON reservations
  WHEN NEW.status IN ('booked', 'seated')
  BEGIN
    SELECT RAISE(ABORT, 'table_conflict') WHERE EXISTS (
      SELECT 1 FROM reservations r
      WHERE r.id <> NEW.id AND r.table_id = NEW.table_id AND r.status IN ('booked', 'seated')
        AND r.start < NEW."end" AND NEW.start < r."end"
    );
  END;
  `,
  // An upsert fires BEFORE INSERT even when it resolves to an update, so a row must not conflict with itself.
  `
  DROP TRIGGER reservations_no_overlap_insert;
  CREATE TRIGGER reservations_no_overlap_insert
  BEFORE INSERT ON reservations
  WHEN NEW.status IN ('booked', 'seated')
  BEGIN
    SELECT RAISE(ABORT, 'table_conflict') WHERE EXISTS (
      SELECT 1 FROM reservations r
      WHERE r.id <> NEW.id AND r.table_id = NEW.table_id AND r.status IN ('booked', 'seated')
        AND r.start < NEW."end" AND NEW.start < r."end"
    );
  END;
  `,
  `
  CREATE TABLE menu_items (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    price_paise INTEGER NOT NULL CHECK (price_paise >= 0),
    diet TEXT NOT NULL CHECK (diet IN ('veg', 'non_veg')),
    available INTEGER NOT NULL CHECK (available IN (0, 1)),
    position INTEGER NOT NULL
  );
  CREATE TABLE orders (
    id TEXT PRIMARY KEY,
    reservation_id TEXT NOT NULL REFERENCES reservations(id),
    status TEXT NOT NULL CHECK (status IN ('placed', 'preparing', 'served')),
    client_request_id TEXT UNIQUE,
    created_at TEXT NOT NULL
  );
  CREATE INDEX orders_reservation ON orders (reservation_id);
  CREATE TABLE order_lines (
    order_id TEXT NOT NULL REFERENCES orders(id),
    position INTEGER NOT NULL,
    menu_item_id TEXT NOT NULL,
    name TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_paise INTEGER NOT NULL CHECK (unit_price_paise >= 0),
    PRIMARY KEY (order_id, position)
  );
  CREATE TABLE payments (
    id TEXT PRIMARY KEY,
    reservation_id TEXT NOT NULL REFERENCES reservations(id),
    method TEXT NOT NULL CHECK (method IN ('card', 'upi', 'pay_at_table')),
    purpose TEXT NOT NULL CHECK (purpose IN ('deposit', 'bill')),
    amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
    settles INTEGER NOT NULL CHECK (settles IN (0, 1)),
    client_request_id TEXT UNIQUE,
    created_at TEXT NOT NULL
  );
  CREATE INDEX payments_reservation ON payments (reservation_id);
  `,
  // Cancel and no-show record a simulated refund. Existing rows are copied unchanged.
  `
  CREATE TABLE payments_v4 (
    id TEXT PRIMARY KEY,
    reservation_id TEXT NOT NULL REFERENCES reservations(id),
    method TEXT NOT NULL CHECK (method IN ('card', 'upi', 'pay_at_table')),
    purpose TEXT NOT NULL CHECK (purpose IN ('deposit', 'bill', 'refund')),
    amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
    settles INTEGER NOT NULL CHECK (settles IN (0, 1)),
    client_request_id TEXT UNIQUE,
    created_at TEXT NOT NULL
  );
  INSERT INTO payments_v4 (id, reservation_id, method, purpose, amount_paise, settles, client_request_id, created_at)
    SELECT id, reservation_id, method, purpose, amount_paise, settles, client_request_id, created_at FROM payments;
  DROP TABLE payments;
  ALTER TABLE payments_v4 RENAME TO payments;
  CREATE INDEX payments_reservation ON payments (reservation_id);
  `,
  `
  CREATE TABLE staff (
    username TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK (role IN ('host', 'manager')),
    password_hash TEXT NOT NULL
  );
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    username TEXT NOT NULL REFERENCES staff(username),
    role TEXT NOT NULL CHECK (role IN ('host', 'manager')),
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE login_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    attempted_at TEXT NOT NULL,
    ok INTEGER NOT NULL CHECK (ok IN (0, 1))
  );
  CREATE INDEX login_attempts_user ON login_attempts (username, attempted_at);
  `,
];

const CONFLICT_MESSAGE = "That time was just taken. Pick another time.";

type Connections = Map<string, DatabaseSync>;
const globalForDb = globalThis as typeof globalThis & { __tableflowDb?: Connections };

/** One connection per file, kept across dev hot reloads. */
function db(): DatabaseSync {
  const connections = (globalForDb.__tableflowDb ??= new Map());
  let connection = connections.get(DB_FILE);
  if (!connection) {
    mkdirSync(DATA_DIR, { recursive: true });
    connection = new DatabaseSync(DB_FILE);
    connection.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;");
    connections.set(DB_FILE, connection);
  }
  migrate(connection);
  return connection;
}

function schemaVersion(connection: DatabaseSync): number {
  return Number(connection.prepare("PRAGMA user_version").get()?.user_version ?? 0);
}

function migrate(connection: DatabaseSync): void {
  if (schemaVersion(connection) >= MIGRATIONS.length) {
    return;
  }
  inTransaction(connection, () => {
    for (let index = schemaVersion(connection); index < MIGRATIONS.length; index += 1) {
      connection.exec(MIGRATIONS[index]);
      connection.exec(`PRAGMA user_version = ${index + 1}`);
    }
  });
}

function inTransaction<T>(connection: DatabaseSync, work: () => T): T {
  connection.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    connection.exec("COMMIT");
    return result;
  } catch (error) {
    if (connection.isTransaction) {
      connection.exec("ROLLBACK");
    }
    throw error;
  }
}

function isStoreData(value: unknown): value is StoreData {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as StoreData;
  return Array.isArray(record.tables) && Array.isArray(record.reservations);
}

/** First run (or after reset-data): import a pre-SQLite store.json once, otherwise seed demo data. */
function initialData(): StoreData {
  if (!existsSync(LEGACY_FILE)) {
    return createSeedData();
  }
  const parsed: unknown = JSON.parse(readFileSync(LEGACY_FILE, "utf8"));
  if (!isStoreData(parsed)) {
    throw new Error(`Legacy store ${LEGACY_FILE} has an unexpected shape`);
  }
  return parsed;
}

function hasTables(connection: DatabaseSync): boolean {
  return Number(connection.prepare("SELECT COUNT(*) AS n FROM tables").get()?.n ?? 0) > 0;
}

function ensureMenu(connection: DatabaseSync): void {
  const count = Number(connection.prepare("SELECT COUNT(*) AS n FROM menu_items").get()?.n ?? 0);
  if (count > 0) return;
  inTransaction(connection, () => {
    if (Number(connection.prepare("SELECT COUNT(*) AS n FROM menu_items").get()?.n ?? 0) > 0) return;
    const insert = connection.prepare(
      `INSERT INTO menu_items (id, name, category, description, price_paise, diet, available, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    MENU_ITEMS.forEach((item, index) => {
      insert.run(item.id, item.name, item.category, item.description, item.pricePaise, item.diet, item.available ? 1 : 0, index);
    });
  });
}

function ensureData(connection: DatabaseSync): void {
  if (hasTables(connection)) {
    ensureMenu(connection);
    ensureStaff(connection);
    return;
  }
  const importing = existsSync(LEGACY_FILE);
  inTransaction(connection, () => {
    if (hasTables(connection)) {
      return;
    }
    const data = initialData();
    const insertTable = connection.prepare("INSERT INTO tables (id, name, capacity, position) VALUES (?, ?, ?, ?)");
    data.tables.forEach((table, index) => insertTable.run(table.id, table.name, table.capacity, index));
    const upsert = upsertStatement(connection);
    for (const reservation of data.reservations) {
      writeReservation(upsert, reservation);
    }
  });
  if (importing) {
    renameSync(LEGACY_FILE, `${LEGACY_FILE}.migrated`);
  }
  ensureMenu(connection);
  ensureStaff(connection);
}

function ensureStaff(connection: DatabaseSync): void {
  const count = Number(connection.prepare("SELECT COUNT(*) AS n FROM staff").get()?.n ?? 0);
  if (count > 0) return;
  seedStaff(connection);
}

function upsertStatement(connection: DatabaseSync) {
  return connection.prepare(`
    INSERT INTO reservations (id, reference, table_id, party_size, start, "end", status, guest_name, phone,
      source, client_request_id, seated_at, completed_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET
      reference = excluded.reference, table_id = excluded.table_id, party_size = excluded.party_size,
      start = excluded.start, "end" = excluded."end", status = excluded.status,
      guest_name = excluded.guest_name, phone = excluded.phone, source = excluded.source,
      client_request_id = excluded.client_request_id, seated_at = excluded.seated_at,
      completed_at = excluded.completed_at, created_at = excluded.created_at
  `);
}

function writeReservation(upsert: ReturnType<typeof upsertStatement>, r: Reservation): void {
  upsert.run(
    r.id, r.reference, r.tableId, r.partySize, r.start, r.end, r.status, r.guestName, r.phone,
    r.source, r.clientRequestId ?? null, r.seatedAt ?? null, r.completedAt ?? null, r.createdAt,
  );
}

function load(connection: DatabaseSync): StoreData {
  const tables: TableRecord[] = connection
    .prepare("SELECT id, name, capacity FROM tables ORDER BY position")
    .all()
    .map((row) => ({ id: String(row.id), name: String(row.name), capacity: Number(row.capacity) }));
  const reservations: Reservation[] = connection
    .prepare("SELECT * FROM reservations ORDER BY rowid")
    .all()
    .map((row) => {
      const reservation: Reservation = {
        id: String(row.id),
        reference: String(row.reference),
        tableId: String(row.table_id),
        partySize: Number(row.party_size),
        start: String(row.start),
        end: String(row.end),
        status: String(row.status) as Reservation["status"],
        guestName: String(row.guest_name),
        phone: String(row.phone),
        source: String(row.source) as Reservation["source"],
        createdAt: String(row.created_at),
      };
      if (row.client_request_id !== null) reservation.clientRequestId = String(row.client_request_id);
      if (row.seated_at !== null) reservation.seatedAt = String(row.seated_at);
      if (row.completed_at !== null) reservation.completedAt = String(row.completed_at);
      return reservation;
    });
  const menu: MenuItem[] = connection
    .prepare("SELECT * FROM menu_items ORDER BY position")
    .all()
    .map((row) => ({
      id: String(row.id),
      name: String(row.name),
      category: String(row.category),
      description: String(row.description),
      pricePaise: Number(row.price_paise),
      diet: String(row.diet) as MenuItem["diet"],
      available: Number(row.available) === 1,
    }));
  const linesByOrder = new Map<string, Order["lines"]>();
  for (const row of connection.prepare("SELECT * FROM order_lines ORDER BY position").all()) {
    const orderId = String(row.order_id);
    const lines = linesByOrder.get(orderId) ?? [];
    lines.push({
      menuItemId: String(row.menu_item_id),
      name: String(row.name),
      quantity: Number(row.quantity),
      unitPricePaise: Number(row.unit_price_paise),
    });
    linesByOrder.set(orderId, lines);
  }
  const orders: Order[] = connection
    .prepare("SELECT * FROM orders ORDER BY rowid")
    .all()
    .map((row) => {
      const order: Order = {
        id: String(row.id),
        reservationId: String(row.reservation_id),
        status: String(row.status) as Order["status"],
        lines: linesByOrder.get(String(row.id)) ?? [],
        createdAt: String(row.created_at),
      };
      if (row.client_request_id !== null) order.clientRequestId = String(row.client_request_id);
      return order;
    });
  const payments: Payment[] = connection
    .prepare("SELECT * FROM payments ORDER BY rowid")
    .all()
    .map((row) => {
      const payment: Payment = {
        id: String(row.id),
        reservationId: String(row.reservation_id),
        method: String(row.method) as Payment["method"],
        purpose: String(row.purpose) as Payment["purpose"],
        amountPaise: Number(row.amount_paise),
        settles: Number(row.settles) === 1,
        createdAt: String(row.created_at),
      };
      if (row.client_request_id !== null) payment.clientRequestId = String(row.client_request_id);
      return payment;
    });
  return { tables, reservations, menu, orders, payments };
}

function writeMenu(connection: DatabaseSync, before: readonly MenuItem[], after: readonly MenuItem[]): boolean {
  const previous = new Map(before.map((item) => [item.id, JSON.stringify(item)]));
  const update = connection.prepare("UPDATE menu_items SET price_paise = ?, available = ? WHERE id = ?");
  let wrote = false;
  for (const item of after) {
    if (previous.get(item.id) === JSON.stringify(item)) continue;
    update.run(item.pricePaise, item.available ? 1 : 0, item.id);
    wrote = true;
  }
  return wrote;
}

function writeOrders(connection: DatabaseSync, before: readonly Order[], after: readonly Order[]): boolean {
  const previous = new Map(before.map((order) => [order.id, JSON.stringify(order)]));
  const upsert = connection.prepare(
    `INSERT INTO orders (id, reservation_id, status, client_request_id, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET status = excluded.status, client_request_id = excluded.client_request_id`,
  );
  const clearLines = connection.prepare("DELETE FROM order_lines WHERE order_id = ?");
  const insertLine = connection.prepare(
    `INSERT INTO order_lines (order_id, position, menu_item_id, name, quantity, unit_price_paise) VALUES (?, ?, ?, ?, ?, ?)`,
  );
  let wrote = false;
  for (const order of after) {
    if (previous.get(order.id) === JSON.stringify(order)) continue;
    upsert.run(order.id, order.reservationId, order.status, order.clientRequestId ?? null, order.createdAt);
    clearLines.run(order.id);
    order.lines.forEach((line, index) => {
      insertLine.run(order.id, index, line.menuItemId, line.name, line.quantity, line.unitPricePaise);
    });
    wrote = true;
  }
  return wrote;
}

function writePayments(connection: DatabaseSync, before: readonly Payment[], after: readonly Payment[]): boolean {
  const previous = new Map(before.map((payment) => [payment.id, JSON.stringify(payment)]));
  const upsert = connection.prepare(
    `INSERT INTO payments (id, reservation_id, method, purpose, amount_paise, settles, client_request_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       method = excluded.method, purpose = excluded.purpose, amount_paise = excluded.amount_paise,
       settles = excluded.settles, client_request_id = excluded.client_request_id`,
  );
  let wrote = false;
  for (const payment of after) {
    if (previous.get(payment.id) === JSON.stringify(payment)) continue;
    upsert.run(
      payment.id, payment.reservationId, payment.method, payment.purpose, payment.amountPaise,
      payment.settles ? 1 : 0, payment.clientRequestId ?? null, payment.createdAt,
    );
    wrote = true;
  }
  return wrote;
}

function isConflictError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes("table_conflict") || message.includes("UNIQUE constraint failed");
}

/** Changes whenever another connection (another process, reset-data) commits; this connection's own commits do not move it. */
export function dataVersion(): number {
  return Number(db().prepare("PRAGMA data_version").get()?.data_version ?? 0);
}

export function staffDb(): DatabaseSync {
  const connection = db();
  ensureData(connection);
  return connection;
}

export async function readStore(): Promise<StoreData> {
  const connection = db();
  ensureData(connection);
  return load(connection);
}

/**
 * Reads, applies a pure change, and writes the changed rows in one IMMEDIATE transaction.
 * The overlap trigger and unique indexes back up the rules: if either fires, nothing is written and the caller gets a conflict.
 */
export async function transact<T>(work: (current: StoreData) => Outcome<T>): Promise<Outcome<T>> {
  const connection = db();
  ensureData(connection);
  try {
    let wrote = false;
    const result = inTransaction(connection, () => {
      const current = load(connection);
      const outcome = work(current);
      if (outcome.ok && outcome.store !== current) {
        const before = new Map(current.reservations.map((r) => [r.id, JSON.stringify(r)]));
        const upsert = upsertStatement(connection);
        for (const reservation of outcome.store.reservations) {
          if (before.get(reservation.id) !== JSON.stringify(reservation)) {
            writeReservation(upsert, reservation);
            wrote = true;
          }
        }
        if (outcome.store.orders && writeOrders(connection, current.orders ?? [], outcome.store.orders)) wrote = true;
        if (outcome.store.payments && writePayments(connection, current.payments ?? [], outcome.store.payments)) wrote = true;
        if (outcome.store.menu && writeMenu(connection, current.menu ?? [], outcome.store.menu)) wrote = true;
      }
      return outcome;
    });
    if (wrote) {
      publish("change");
    }
    return result;
  } catch (error) {
    if (isConflictError(error)) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn("Store write rejected by conflict check", message);
      const seating = message.includes("table_conflict") || message.includes("reservations.");
      return { ok: false, code: "conflict", error: seating ? CONFLICT_MESSAGE : "That request was already saved." };
    }
    throw error;
  }
}
