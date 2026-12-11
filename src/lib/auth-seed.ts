import { randomBytes, scryptSync } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

/** Demo staff accounts. Shown on the login page and in the README. */
export const DEMO_ACCOUNTS = [
  { username: "host", password: "saffron-host", role: "host" },
  { username: "manager", password: "saffron-manager", role: "manager" },
] as const;

export function hashPassword(password: string, salt = randomBytes(16).toString("hex")): string {
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function seedStaff(connection: DatabaseSync): void {
  const insert = connection.prepare("INSERT INTO staff (username, role, password_hash) VALUES (?, ?, ?)");
  for (const account of DEMO_ACCOUNTS) {
    insert.run(account.username, account.role, hashPassword(account.password));
  }
}
