import { isStaff, requireStaff } from "@/lib/auth-core";
import { refundSettled } from "@/lib/payments";
import { asString, errorResponse, failureResponse, readJsonBody, serverError } from "@/lib/http";
import { transact } from "@/lib/store";

export async function POST(request: Request) {
  const staff = requireStaff(request, "manager");
  if (!isStaff(staff)) return staff;
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const reservationId = asString(parsed.body.reservationId);
  if (!reservationId) return errorResponse(400, "Choose a reservation to refund.");
  try {
    const now = new Date();
    const result = await transact((store) => {
      const reservation = store.reservations.find((item) => item.id === reservationId);
      if (!reservation) return { ok: false, code: "not_found", error: "That reservation no longer exists." };
      const refunded = refundSettled(store, reservation.id, now);
      return { ok: true, value: { refundedPaise: refunded.refundedPaise }, store: refunded.store };
    });
    if (!result.ok) return failureResponse(result);
    return Response.json({ refundedPaise: result.value.refundedPaise });
  } catch (error) {
    return serverError("POST /api/host/refunds failed", error);
  }
}
