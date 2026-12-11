import { asString, failureResponse, readJsonBody, serverError } from "@/lib/http";
import { parseLines, placeOrder, tableView } from "@/lib/orders";
import { transact } from "@/lib/store";

export async function POST(request: Request, { params }: { params: Promise<{ reference: string }> }) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const { reference } = await params;
  const ref = decodeURIComponent(reference);
  try {
    const now = new Date();
    const result = await transact((store) =>
      placeOrder(store, ref, parseLines(parsed.body.lines), asString(parsed.body.clientRequestId) || undefined, now),
    );
    if (!result.ok) return failureResponse(result);
    const view = tableView(result.store, ref);
    if (!view.ok) return failureResponse(view);
    return Response.json({ table: view.value, simulatedNote: view.value.simulatedNote }, { status: 201 });
  } catch (error) {
    return serverError("POST /api/table/[reference]/orders failed", error);
  }
}
