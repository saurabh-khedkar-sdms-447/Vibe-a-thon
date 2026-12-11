// Clears every table and reservation; the app re-seeds around the current time on the next load.
// Safe while the server runs: rows are deleted in a transaction on the same database file.
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const dataDir = process.env.TABLEFLOW_DATA_DIR
  ? path.resolve(process.env.TABLEFLOW_DATA_DIR)
  : path.join(process.cwd(), "data");
const dbFile = path.join(dataDir, "tableflow.db");

rmSync(path.join(dataDir, "store.json"), { force: true });

if (existsSync(dbFile)) {
  const db = new DatabaseSync(dbFile);
  try {
    db.exec("PRAGMA busy_timeout = 5000;");
    const exists = (name) => db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const name of ["sessions", "login_attempts", "payments", "order_lines", "orders", "reservations", "tables"]) {
        if (exists(name)) db.exec(`DELETE FROM "${name}"`);
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } finally {
    db.close();
  }
}

console.log("Demo data will be re-seeded on next page load.");
