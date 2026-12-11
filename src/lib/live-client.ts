"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

/** connecting: first attempt; live: SSE open; polling: SSE down, re-fetching every POLL_MS while it reconnects. */
export type LiveStatus = "connecting" | "live" | "polling";

const EVENTS_URL = "/api/events";
export const POLL_MS = 5_000;
const RECONNECT_MS = 3_000;

type Listener = () => void;

/** One EventSource per page, shared by every subscriber, opened on first use and closed when the last one leaves. */
const live = {
  status: "connecting" as LiveStatus,
  source: null as EventSource | null,
  listeners: new Set<Listener>(),
  statusListeners: new Set<Listener>(),
  poll: null as ReturnType<typeof setInterval> | null,
  reconnect: null as ReturnType<typeof setTimeout> | null,
};

function setStatus(status: LiveStatus) {
  if (live.status === status) return;
  live.status = status;
  live.statusListeners.forEach((listener) => listener());
}

function notify() {
  live.listeners.forEach((listener) => listener());
}

function startPolling() {
  live.poll ??= setInterval(notify, POLL_MS);
}

function stopPolling() {
  if (live.poll) clearInterval(live.poll);
  live.poll = null;
}

function connect() {
  if (live.source || live.listeners.size === 0) return;
  const source = new EventSource(EVENTS_URL);
  live.source = source;
  source.addEventListener("open", () => {
    setStatus("live");
    stopPolling();
  });
  // Sent on every (re)connect: re-fetch once in case something changed while disconnected.
  source.addEventListener("hello", notify);
  source.addEventListener("change", notify);
  source.addEventListener("error", () => {
    setStatus("polling");
    startPolling();
    if (source.readyState === EventSource.CLOSED) {
      // The browser gave up (server refused or restarted); retry ourselves.
      live.source = null;
      live.reconnect ??= setTimeout(() => {
        live.reconnect = null;
        connect();
      }, RECONNECT_MS);
    }
  });
}

function disconnect() {
  live.source?.close();
  live.source = null;
  stopPolling();
  if (live.reconnect) clearTimeout(live.reconnect);
  live.reconnect = null;
  setStatus("connecting");
}

/**
 * Calls `onChange` whenever reservations may have changed (pushed by SSE, or every 5 s while SSE is down).
 * Pass `enabled: false` to stay unsubscribed. Returns the connection status for the Live indicator.
 */
export function useLiveUpdates(onChange: () => void, enabled = true): LiveStatus {
  const callback = useRef(onChange);
  useEffect(() => {
    callback.current = onChange;
  });

  useEffect(() => {
    if (!enabled) return;
    const listener = () => callback.current();
    live.listeners.add(listener);
    connect();
    return () => {
      live.listeners.delete(listener);
      if (live.listeners.size === 0) disconnect();
    };
  }, [enabled]);

  return useSyncExternalStore(
    (listener) => {
      live.statusListeners.add(listener);
      return () => live.statusListeners.delete(listener);
    },
    () => live.status,
    () => "connecting",
  );
}
