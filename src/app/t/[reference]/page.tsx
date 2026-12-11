import { connection } from "next/server";
import { Suspense } from "react";
import { TableSession } from "@/components/TableSession";
import { Alert } from "@/components/ui/Alert";
import { tableView } from "@/lib/orders";
import { readStore } from "@/lib/store";

async function TableData({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  await connection();
  const view = tableView(await readStore(), decodeURIComponent(reference));
  if (!view.ok) return <Alert tone="error">{view.error}</Alert>;
  return <TableSession initial={view.value} />;
}

export default function TablePage({ params }: { params: Promise<{ reference: string }> }) {
  return (
    <Suspense
      fallback={
        <div role="status" aria-label="Loading the bill" className="h-80 animate-pulse rounded-md bg-line/50" />
      }
    >
      <TableData params={params} />
    </Suspense>
  );
}
