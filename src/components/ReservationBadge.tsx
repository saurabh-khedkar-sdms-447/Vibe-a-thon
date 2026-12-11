import { Badge, type BadgeTone } from "./ui/Badge";
import type { DerivedTableStatus, ReservationStatus } from "@/lib/types";

const reservation: Record<ReservationStatus, { tone: BadgeTone; label: string }> = {
  booked: { tone: "reserved", label: "Booked" },
  seated: { tone: "seated", label: "Seated" },
  completed: { tone: "done", label: "Completed" },
  cancelled: { tone: "bad", label: "Cancelled" },
  no_show: { tone: "late", label: "No-show" },
};

export const TABLE_STATUS_LABEL: Record<DerivedTableStatus, string> = {
  free: "Free",
  reserved: "Reserved",
  seated: "Seated",
  done: "Done",
};

export function ReservationBadge({ status }: { status: ReservationStatus }) {
  return <Badge tone={reservation[status].tone}>{reservation[status].label}</Badge>;
}

export function LateBadge() {
  return <Badge tone="late">Late</Badge>;
}
