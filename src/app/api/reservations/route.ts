import { asInt, asString, failureResponse, readJsonBody, serverError } from "@/lib/http";
import { createBooking, toGuestView } from "@/lib/reservations";
import { transact } from "@/lib/store";

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }
  const { body } = parsed;
  try {
    const now = new Date();
    const result = await transact((store) =>
      createBooking(
        store,
        {
          guestName: asString(body.guestName),
          phone: asString(body.phone),
          partySize: asInt(body.partySize),
          start: asString(body.start),
          clientRequestId: asString(body.clientRequestId) || undefined,
        },
        now,
      ),
    );
    if (!result.ok) {
      return failureResponse(result);
    }
    const { reservation, duplicate } = result.value;
    return Response.json(
      { reservation: toGuestView(reservation, now), duplicate },
      { status: duplicate ? 200 : 201 },
    );
  } catch (error) {
    return serverError("POST /api/reservations failed", error);
  }
}
