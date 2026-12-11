import type { Outcome } from "./reservations";
import type { MenuItem, StoreData } from "./types";

function fail(error: string): Outcome<MenuItem> {
  return { ok: false, code: "invalid", error };
}

/** Manager edit. Price stays integer paise. */
export function updateMenuItem(
  store: StoreData,
  id: string,
  patch: { available?: unknown; pricePaise?: unknown },
): Outcome<MenuItem> {
  const menu = store.menu ?? [];
  const current = menu.find((item) => item.id === id);
  if (!current) return { ok: false, code: "not_found", error: "That dish is not on the menu." };
  let pricePaise = current.pricePaise;
  if (patch.pricePaise !== undefined) {
    if (typeof patch.pricePaise !== "number" || !Number.isInteger(patch.pricePaise) || patch.pricePaise < 0 || patch.pricePaise > 1_000_000) {
      return fail("Price must be a whole number of paise.");
    }
    pricePaise = patch.pricePaise;
  }
  let available = current.available;
  if (patch.available !== undefined) {
    if (typeof patch.available !== "boolean") return fail("Availability must be true or false.");
    available = patch.available;
  }
  const updated: MenuItem = { ...current, pricePaise, available };
  return {
    ok: true,
    value: updated,
    store: { ...store, menu: menu.map((item) => (item.id === id ? updated : item)) },
  };
}
