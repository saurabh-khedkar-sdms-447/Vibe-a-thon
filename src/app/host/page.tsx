import { connection } from "next/server";
import { Suspense } from "react";
import { HostDashboard } from "@/components/HostDashboard";
import { requireStaffPage } from "@/lib/auth";
import { hostView } from "@/lib/reservations";
import { readStore } from "@/lib/store";

async function HostData() {
  await connection();
  const staff = await requireStaffPage("/host");
  const view = hostView(await readStore(), new Date());
  return <HostDashboard initial={view} role={staff.role} username={staff.username} />;
}

export default function HostPage() {
  return (
    <Suspense
      fallback={
        <div role="status" aria-label="Loading the floor" className="flex animate-pulse flex-col gap-6">
          <div className="h-8 w-40 rounded-sm bg-line" />
          <div className="h-80 rounded-md bg-line/50" />
        </div>
      }
    >
      <HostData />
    </Suspense>
  );
}
