import { isStaff, requireStaff } from "@/lib/auth-core";
import { asString, errorResponse, failureResponse, readJsonBody, serverError } from "@/lib/http";
import { applyHostAction, HOST_ACTIONS, hostView, type HostAction } from "@/lib/reservations";
import { transact } from "@/lib/store";

function isHostAction(value: string): value is HostAction {
  return (HOST_ACTIONS as readonly string[]).includes(value);
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = requireStaff(request);
  if (!isStaff(staff)) return staff;
  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }
  const action = asString(parsed.body.action);
  if (!isHostAction(action)) {
    return errorResponse(400, `Action must be one of: ${HOST_ACTIONS.join(", ")}.`);
  }
  const { id } = await params;
  try {
    const now = new Date();
    const result = await transact((store) => applyHostAction(store, id, action, now, { refund: staff.role === "manager" }));
    if (!result.ok) {
      return failureResponse(result);
    }
    return Response.json({
      reservation: result.value,
      view: hostView(result.store, now),
      refundedPaise: result.value.refundedPaise ?? 0,
    });
  } catch (error) {
    return serverError("POST /api/host/reservations/[id] failed", error);
  }
}
