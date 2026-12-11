export type BadgeTone = "free" | "reserved" | "seated" | "done" | "late" | "bad";

const tones: Record<BadgeTone, { box: string; dot: string }> = {
  free: { box: "bg-free-soft text-free", dot: "bg-free" },
  reserved: { box: "bg-reserved-soft text-reserved", dot: "bg-reserved" },
  seated: { box: "bg-seated-soft text-seated", dot: "bg-seated" },
  done: { box: "bg-done-soft text-done", dot: "bg-done" },
  late: { box: "bg-late-soft text-late", dot: "bg-late" },
  bad: { box: "bg-bad-soft text-bad", dot: "bg-bad" },
};

export function Badge({ children, tone }: { children: React.ReactNode; tone: BadgeTone }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ${tones[tone].box}`}
    >
      <span aria-hidden className={`size-1.5 rounded-full ${tones[tone].dot}`} />
      {children}
    </span>
  );
}
