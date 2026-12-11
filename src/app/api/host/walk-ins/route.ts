import { isStaff, requireStaff } from "@/lib/auth-core";
import { asInt, asString, failureResponse, readJsonBody, serverError } from "@/lib/http";
import { addWalkIn, hostView } from "@/lib/reservations";
import { transact } from "@/lib/store";

export async function POST(request: Request) {
  const staff = requireStaff(request);
  if (!isStaff(staff)) return staff;
  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    return parsed.response;
  }
  const { body } = parsed;
  try {
    const now = new Date();
    const result = await transact((store) =>
      addWalkIn(
        store,
        {
          partySize: asInt(body.partySize),
          guestName: asString(body.guestName),
          phone: asString(body.phone),
        },
        now,
      ),
    );
    if (!result.ok) {
      return failureResponse(result);
    }
    return Response.json(
      {
        reservation: result.value.reservation,
        tableName: result.value.tableName,
        view: hostView(result.store, now),
      },
      { status: 201 },
    );
  } catch (error) {
    return serverError("POST /api/host/walk-ins failed", error);
  }
}
