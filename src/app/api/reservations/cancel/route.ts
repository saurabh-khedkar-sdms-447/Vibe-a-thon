import { asString, failureResponse, readJsonBody, serverError } from "@/lib/http";
import { cancelGuestReservation } from "@/lib/reservations";
import { transact } from "@/lib/store";

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }
  try {
    const now = new Date();
    const result = await transact((store) =>
      cancelGuestReservation(
        store,
        asString(parsed.body.reference),
        asString(parsed.body.phone),
        now,
      ),
    );
    if (!result.ok) {
      return failureResponse(result);
    }
    return Response.json({ reservation: result.value, refundedPaise: result.value.refundedPaise ?? 0 });
  } catch (error) {
    return serverError("POST /api/reservations/cancel failed", error);
  }
}
