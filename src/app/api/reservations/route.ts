import { asInt, asString, failureResponse, readJsonBody, serverError } from "@/lib/http";
import { bookWithExtras, guestBill, parseLines } from "@/lib/orders";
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
      bookWithExtras(
        store,
        {
          guestName: asString(body.guestName),
          phone: asString(body.phone),
          partySize: asInt(body.partySize),
          start: asString(body.start),
          clientRequestId: asString(body.clientRequestId) || undefined,
          lines: parseLines(body.lines),
          payDeposit: body.payDeposit === true,
          depositMethod: asString(body.depositMethod) || "card",
        },
        now,
      ),
    );
    if (!result.ok) {
      return failureResponse(result);
    }
    const { reservation, duplicate } = result.value;
    const view = guestBill(reservation, result.store, now);
    return Response.json(
      { reservation: view.reservation, bill: view.bill, simulatedNote: view.simulatedNote, duplicate },
      { status: duplicate ? 200 : 201 },
    );
  } catch (error) {
    return serverError("POST /api/reservations failed", error);
  }
}
