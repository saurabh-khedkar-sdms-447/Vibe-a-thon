import { isStaff, requireStaff } from "@/lib/auth-core";
import { asString, errorResponse, failureResponse, readJsonBody, serverError } from "@/lib/http";
import { setOrderStatus } from "@/lib/orders";
import { hostView } from "@/lib/reservations";
import { transact } from "@/lib/store";
import type { OrderStatus } from "@/lib/types";

function isOrderStatus(value: string): value is OrderStatus {
  return value === "preparing" || value === "served" || value === "placed";
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = requireStaff(request);
  if (!isStaff(staff)) return staff;
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const status = asString(parsed.body.status);
  if (!isOrderStatus(status) || status === "placed") {
    return errorResponse(400, "Status must be preparing or served.");
  }
  const { id } = await params;
  try {
    const now = new Date();
    const result = await transact((store) => setOrderStatus(store, id, status));
    if (!result.ok) return failureResponse(result);
    return Response.json({ order: result.value, view: hostView(result.store, now) });
  } catch (error) {
    return serverError("POST /api/host/orders/[id] failed", error);
  }
}
