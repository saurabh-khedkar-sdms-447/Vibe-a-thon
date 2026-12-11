import { connection } from "next/server";
import { Suspense } from "react";
import { TableSession } from "@/components/TableSession";
import { Alert } from "@/components/ui/Alert";
import { tableView } from "@/lib/orders";
import { readStore } from "@/lib/store";

async function TableData({ reference }: { reference: string }) {
  await connection();
  const view = tableView(await readStore(), reference);
  if (!view.ok) return <Alert tone="error">{view.error}</Alert>;
  return <TableSession initial={view.value} />;
}

export default async function TablePage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  return (
    <Suspense
      fallback={
        <div role="status" aria-label="Loading the bill" className="h-80 animate-pulse rounded-md bg-line/50" />
      }
    >
      <TableData reference={decodeURIComponent(reference)} />
    </Suspense>
  );
}
