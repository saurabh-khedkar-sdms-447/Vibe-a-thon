import { POLL_MS, type LiveStatus } from "@/lib/live-client";

const LABEL: Record<LiveStatus, { text: string; hint: string; dot: string }> = {
  live: { text: "Live", hint: "Updates appear instantly.", dot: "bg-free" },
  polling: {
    text: "Reconnecting",
    hint: `Live connection lost. Checking every ${POLL_MS / 1000} seconds until it is back.`,
    dot: "bg-late",
  },
  connecting: { text: "Connecting", hint: "Starting live updates.", dot: "bg-line-strong" },
};

export function LiveIndicator({ status }: { status: LiveStatus }) {
  const label = LABEL[status];
  return (
    <span
      role="status"
      title={label.hint}
      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted"
    >
      <span className="relative flex size-2" aria-hidden>
        {status === "live" ? (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-free/50 motion-reduce:hidden" />
        ) : null}
        <span className={`relative inline-flex size-2 rounded-full ${label.dot}`} />
      </span>
      {label.text}
      <span className="sr-only">. {label.hint}</span>
    </span>
  );
}
