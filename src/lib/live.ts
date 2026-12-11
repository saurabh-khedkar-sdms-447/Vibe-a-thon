import { publish, subscribe, subscriberCount } from "./live-bus";
import { nextTimeChange } from "./reservations";
import { dataVersion, readStore } from "./store";

const WATCH_MS = 1_000;

type Watcher = { timer: ReturnType<typeof setInterval>; nextAt: number | null; dataVersion: number; stop: () => void };
const globalForWatch = globalThis as typeof globalThis & { __tableflowWatch?: Watcher };

async function planNext(watcher: Watcher): Promise<void> {
  try {
    const next = nextTimeChange(await readStore(), new Date());
    watcher.nextAt = next ? next.getTime() : null;
  } catch (error) {
    console.error("Could not plan the next time-based update", error);
  }
}

/**
 * While anyone listens, checks once a second for a time boundary passing (grace expiry, done to free)
 * or a commit from another process (reset-data), and publishes so screens re-fetch.
 */
export function ensureWatching(): void {
  if (globalForWatch.__tableflowWatch) {
    return;
  }
  const watcher: Watcher = {
    nextAt: null,
    dataVersion: dataVersion(),
    timer: setInterval(() => {
      if (subscriberCount() <= 1) {
        // Only the watcher's own listener is left.
        watcher.stop();
        return;
      }
      const version = dataVersion();
      if (version !== watcher.dataVersion) {
        watcher.dataVersion = version;
        publish("external");
      } else if (watcher.nextAt !== null && Date.now() >= watcher.nextAt) {
        watcher.nextAt = null;
        publish("time");
      }
    }, WATCH_MS),
    stop: () => {
      clearInterval(watcher.timer);
      unsubscribe();
      globalForWatch.__tableflowWatch = undefined;
    },
  };
  const unsubscribe = subscribe(() => void planNext(watcher));
  globalForWatch.__tableflowWatch = watcher;
  void planNext(watcher);
}
