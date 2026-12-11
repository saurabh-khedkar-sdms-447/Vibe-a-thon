/** Why subscribers should re-fetch: a write here, a time boundary passed, or another process changed the database. */
export type LiveReason = "change" | "time" | "external";
export type LiveEvent = { version: number; reason: LiveReason; at: string };
type Listener = (event: LiveEvent) => void;

type Bus = { version: number; listeners: Set<Listener> };

// Route handlers can be bundled separately, so the bus lives on globalThis to be shared by all of them.
const globalForBus = globalThis as typeof globalThis & { __tableflowBus?: Bus };

function bus(): Bus {
  return (globalForBus.__tableflowBus ??= { version: 0, listeners: new Set() });
}

export function currentVersion(): number {
  return bus().version;
}

export function subscriberCount(): number {
  return bus().listeners.size;
}

export function publish(reason: LiveReason): LiveEvent {
  const state = bus();
  state.version += 1;
  const event: LiveEvent = { version: state.version, reason, at: new Date().toISOString() };
  for (const listener of [...state.listeners]) {
    try {
      listener(event);
    } catch (error) {
      console.error("Live update listener failed", error);
    }
  }
  return event;
}

export function subscribe(listener: Listener): () => void {
  const { listeners } = bus();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
