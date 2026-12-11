import { asString, errorResponse, failureResponse, readJsonBody, serverError } from "@/lib/http";
import { tableView } from "@/lib/orders";
import { payBill, SIMULATED_NOTE } from "@/lib/payments";
import { transact } from "@/lib/store";
import type { PayMethod } from "@/lib/types";

function isMethod(value: string): value is PayMethod {
  return value === "card" || value === "upi" || value === "pay_at_table";
}

export async function POST(request: Request, { params }: { params: Promise<{ reference: string }> }) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const method = asString(parsed.body.method);
  if (!isMethod(method)) return errorResponse(400, "Choose card, UPI, or pay at table.");
  const { reference } = await params;
  const ref = decodeURIComponent(reference);
  try {
    const now = new Date();
    const result = await transact((store) =>
      payBill(store, ref, method, asString(parsed.body.clientRequestId) || undefined, now),
    );
    if (!result.ok) return failureResponse(result);
    const view = tableView(result.store, ref);
    if (!view.ok) return failureResponse(view);
    return Response.json({
      table: view.value,
      payment: { method: result.value.method, amountPaise: result.value.amountPaise, settles: result.value.settles },
      simulatedNote: SIMULATED_NOTE,
    });
  } catch (error) {
    return serverError("POST /api/table/[reference]/pay failed", error);
  }
}
