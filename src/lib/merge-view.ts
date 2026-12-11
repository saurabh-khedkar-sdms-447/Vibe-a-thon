import type { HostView } from "./reservations";

/** Keeps the previous object for every item whose content is unchanged, so memoised rows skip re-rendering. */
export function reuseUnchanged<T extends { id: string }>(previous: readonly T[], next: readonly T[]): T[] {
  const byId = new Map(previous.map((item) => [item.id, item]));
  let same = previous.length === next.length;
  const merged = next.map((item, index) => {
    const old = byId.get(item.id);
    const kept = old !== undefined && JSON.stringify(old) === JSON.stringify(item) ? old : item;
    if (kept !== previous[index]) same = false;
    return kept;
  });
  return same ? (previous as T[]) : merged;
}

/** Returns `previous` itself when nothing visible changed, so a live update with no difference renders nothing. */
export function mergeHostView(previous: HostView, next: HostView): HostView {
  const floor = reuseUnchanged(previous.floor, next.floor);
  const reservations = reuseUnchanged(previous.reservations, next.reservations);
  if (
    floor === previous.floor &&
    reservations === previous.reservations &&
    next.dateLabel === previous.dateLabel &&
    next.nowLabel === previous.nowLabel
  ) {
    return previous;
  }
  return { ...next, floor, reservations };
}
