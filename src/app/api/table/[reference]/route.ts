import { connection } from "next/server";
import { failureResponse, serverError } from "@/lib/http";
import { tableView } from "@/lib/orders";
import { readStore } from "@/lib/store";

export async function GET(_request: Request, { params }: { params: Promise<{ reference: string }> }) {
  await connection();
  const { reference } = await params;
  try {
    const view = tableView(await readStore(), decodeURIComponent(reference));
    if (!view.ok) return failureResponse(view);
    return Response.json(view.value, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return serverError("GET /api/table/[reference] failed", error);
  }
}
