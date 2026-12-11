import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { hashPassword } from "./auth-seed";
import { errorResponse } from "./http";
import { staffDb } from "./store";

export const SESSION_COOKIE = "tableflow_session";
export const SESSION_HOURS = 8;
const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_MAX_FAILURES = 5;

export type StaffRole = "host" | "manager";

export type StaffSession = {
  username: string;
  role: StaffRole;
  expiresAt: string;
};

const DUMMY_HASH = hashPassword("not-a-real-password", "00".repeat(16));

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function safeReturnPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/login")) return "/host";
  return value;
}

function cookieValue(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return undefined;
}

export function readSession(token: string | undefined, now: Date): StaffSession | null {
  if (!token) return null;
  const row = staffDb()
    .prepare("SELECT username, role, expires_at FROM sessions WHERE token_hash = ?")
    .get(tokenHash(token));
  if (!row) return null;
  const expiresAt = String(row.expires_at);
  if (new Date(expiresAt).getTime() <= now.getTime()) {
    staffDb().prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash(token));
    return null;
  }
  const role = String(row.role);
  if (role !== "host" && role !== "manager") return null;
  return { username: String(row.username), role, expiresAt };
}

export function createSession(username: string, role: StaffRole, now: Date): { token: string; expiresAt: string } {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(now.getTime() + SESSION_HOURS * 60 * 60_000).toISOString();
  staffDb()
    .prepare("INSERT INTO sessions (token_hash, username, role, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(tokenHash(token), username, role, expiresAt, now.toISOString());
  return { token, expiresAt };
}

export function destroySession(token: string | undefined): void {
  if (!token) return;
  staffDb().prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash(token));
}

export function sessionCookie(token: string, maxAgeSeconds: number): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

function recentFailures(username: string, now: Date): number {
  const since = new Date(now.getTime() - LOGIN_WINDOW_MS).toISOString();
  const row = staffDb()
    .prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE username = ? AND ok = 0 AND attempted_at >= ?")
    .get(username, since);
  return Number(row?.n ?? 0);
}

function recordAttempt(username: string, ok: boolean, now: Date): void {
  staffDb()
    .prepare("INSERT INTO login_attempts (username, attempted_at, ok) VALUES (?, ?, ?)")
    .run(username, now.toISOString(), ok ? 1 : 0);
}

export function login(
  username: string,
  password: string,
  now: Date,
): { ok: true; token: string; role: StaffRole } | { ok: false; status: 401 | 429; error: string } {
  const name = username.trim().toLowerCase().slice(0, 40);
  if (recentFailures(name, now) >= LOGIN_MAX_FAILURES) {
    return { ok: false, status: 429, error: "Too many sign-in attempts. Try again later." };
  }
  const row = staffDb().prepare("SELECT username, role, password_hash FROM staff WHERE username = ?").get(name);
  const stored = row ? String(row.password_hash) : DUMMY_HASH;
  const matches = verifyPassword(password, stored) && Boolean(row);
  if (!matches || !row) {
    recordAttempt(name, false, now);
    return { ok: false, status: 401, error: "Username or password is wrong." };
  }
  const role = String(row.role);
  if (role !== "host" && role !== "manager") {
    return { ok: false, status: 401, error: "Username or password is wrong." };
  }
  recordAttempt(name, true, now);
  staffDb().prepare("DELETE FROM login_attempts WHERE username = ? AND ok = 0").run(name);
  const session = createSession(String(row.username), role, now);
  return { ok: true, token: session.token, role };
}

/** One gate for host APIs. Missing or expired sessions get 401. A host on a manager route gets 403. */
export function requireStaff(request: Request, role?: "manager"): StaffSession | Response {
  const session = readSession(cookieValue(request.headers.get("cookie"), SESSION_COOKIE), new Date());
  if (!session) return errorResponse(401, "Sign in required.");
  if (role === "manager" && session.role !== "manager") {
    return errorResponse(403, "Only a manager can do that.");
  }
  return session;
}

export function isStaff(value: StaffSession | Response): value is StaffSession {
  return !(value instanceof Response);
}

export function tokenFromRequest(request: Request): string | undefined {
  return cookieValue(request.headers.get("cookie"), SESSION_COOKIE);
}

/** Test helper: write a session that has already expired. */
export function insertExpiredSession(token: string, username: string, role: StaffRole, now: Date): void {
  staffDb()
    .prepare("INSERT INTO sessions (token_hash, username, role, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(tokenHash(token), username, role, new Date(now.getTime() - 1000).toISOString(), now.toISOString());
}
