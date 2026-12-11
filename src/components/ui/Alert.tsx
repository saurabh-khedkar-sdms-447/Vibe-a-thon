import { Icon, type IconName } from "./Icon";

type Tone = "error" | "success" | "info";

const tones: Record<Tone, { box: string; icon: IconName }> = {
  error: { box: "border-bad/25 bg-bad-soft text-bad", icon: "alert" },
  success: { box: "border-ok/25 bg-ok-soft text-ok", icon: "check" },
  info: { box: "border-info/25 bg-info-soft text-info", icon: "alert" },
};

export function Alert({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`flex animate-enter items-start gap-2 rounded-md border px-3 py-2.5 text-sm ${tones[tone].box}`}
    >
      <Icon name={tones[tone].icon} className="mt-0.5 size-4" />
      <span>{children}</span>
    </p>
  );
}
