import assert from "node:assert/strict";
import { readdirSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = mkdtempSync(path.join(tmpdir(), "tableflow-auth-"));
process.env.TABLEFLOW_DATA_DIR = dataDir;

const {
  createSession,
  insertExpiredSession,
  isStaff,
  login,
  readSession,
  requireStaff,
  SESSION_COOKIE,
} = await import("./auth-core");
const { updateMenuItem } = await import("./menu-admin");
const { readStore, transact } = await import("./store");

after(() => rmSync(dataDir, { recursive: true, force: true }));

function request(cookie?: string) {
  return new Request("http://localhost/api/host", {
    headers: cookie ? { cookie: `${SESSION_COOKIE}=${cookie}` } : {},
  });
}

function hostRouteFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...hostRouteFiles(full));
    else if (entry.name === "route.ts") found.push(full);
  }
  return found;
}

describe("staff authentication", () => {
  it("protects every host API route with the staff check", async () => {
    await readStore();
    const files = hostRouteFiles(path.join(process.cwd(), "src/app/api/host"));
    assert.ok(files.length >= 6);
    for (const file of files) {
      assert.match(readFileSync(file, "utf8"), /requireStaff\(/, file);
    }
    const denied = requireStaff(request());
    assert.equal(isStaff(denied), false);
    if (!isStaff(denied)) assert.equal(denied.status, 401);
  });

  it("rejects a wrong password and accepts the seeded host", async () => {
    await readStore();
    const wrong = login("host", "wrong-password", new Date());
    assert.equal(wrong.ok, false);
    if (wrong.ok) return;
    assert.equal(wrong.status, 401);
    const right = login("host", "saffron-host", new Date());
    assert.equal(right.ok, true);
    if (!right.ok) return;
    const allowed = requireStaff(request(right.token));
    assert.equal(isStaff(allowed), true);
  });

  it("rejects an expired session", async () => {
    await readStore();
    const token = "expired-session-token";
    insertExpiredSession(token, "host", "host", new Date());
    assert.equal(readSession(token, new Date()), null);
    const denied = requireStaff(request(token));
    assert.equal(isStaff(denied), false);
    if (!isStaff(denied)) assert.equal(denied.status, 401);
  });

  it("lets a host use the floor and keeps menu changes and refunds for a manager", async () => {
    await readStore();
    const host = createSession("host", "host", new Date());
    const manager = createSession("manager", "manager", new Date());
    assert.equal(isStaff(requireStaff(request(host.token))), true);

    const hostMenu = requireStaff(request(host.token), "manager");
    assert.equal(isStaff(hostMenu), false);
    if (!isStaff(hostMenu)) assert.equal(hostMenu.status, 403);
    const hostRefund = requireStaff(request(host.token), "manager");
    assert.equal(isStaff(hostRefund), false);
    if (!isStaff(hostRefund)) assert.equal(hostRefund.status, 403);

    const managerGate = requireStaff(request(manager.token), "manager");
    assert.equal(isStaff(managerGate), true);
    const saved = await transact((store) => updateMenuItem(store, "masala-chai", { available: false }));
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    assert.equal(saved.value.available, false);
  });

  it("rate-limits repeated wrong passwords", async () => {
    await readStore();
    for (let i = 0; i < 5; i += 1) {
      const attempt = login("manager", "nope", new Date());
      assert.equal(attempt.ok, false);
      if (!attempt.ok) assert.equal(attempt.status, 401);
    }
    const blocked = login("manager", "saffron-manager", new Date());
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.status, 429);
  });
});
