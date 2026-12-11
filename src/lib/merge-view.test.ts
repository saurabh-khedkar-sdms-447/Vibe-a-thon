import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mergeHostView, reuseUnchanged } from "./merge-view";
import { hostView } from "./reservations";
import { createSeedData } from "./seed";

describe("partial live updates", () => {
  it("keeps unchanged items and replaces only the changed one", () => {
    const before = [{ id: "a", n: 1 }, { id: "b", n: 2 }];
    const after = reuseUnchanged(before, [{ id: "a", n: 1 }, { id: "b", n: 3 }]);
    assert.equal(after[0], before[0]);
    assert.notEqual(after[1], before[1]);
    assert.equal(after[1].n, 3);
  });

  it("returns the same array when nothing changed", () => {
    const before = [{ id: "a", n: 1 }];
    assert.equal(reuseUnchanged(before, [{ id: "a", n: 1 }]), before);
  });

  it("a host view with no visible change is returned as-is", () => {
    const now = new Date();
    const store = createSeedData();
    const first = hostView(store, now);
    assert.equal(mergeHostView(first, hostView(store, now)), first);
  });

  it("a status change on one table leaves the other tables untouched", () => {
    const now = new Date();
    const store = createSeedData();
    const first = hostView(store, now);
    const cancelled = {
      ...store,
      reservations: store.reservations.map((r) => (r.status === "seated" && r.id === "res-05" ? { ...r, status: "completed" as const, completedAt: now.toISOString() } : r)),
    };
    const merged = mergeHostView(first, hostView(cancelled, now));
    const changed = merged.floor.filter((table, index) => table !== first.floor[index]);
    assert.deepEqual(changed.map((t) => t.id), ["tbl-08"]);
    assert.equal(merged.floor[0], first.floor[0]);
  });
});
