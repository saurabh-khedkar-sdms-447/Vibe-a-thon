import { asString, failureResponse, readJsonBody, serverError } from "@/lib/http";
import { lookupGuestReservation } from "@/lib/reservations";
import { readStore } from "@/lib/store";

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }
  try {
    const result = lookupGuestReservation(
      await readStore(),
      asString(parsed.body.reference),
      asString(parsed.body.phone),
      new Date(),
    );
    if (!result.ok) {
      return failureResponse(result);
    }
    return Response.json({ reservation: result.value });
  } catch (error) {
    return serverError("POST /api/reservations/lookup failed", error);
  }
}
