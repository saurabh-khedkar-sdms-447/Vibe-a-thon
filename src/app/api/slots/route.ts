import { connection } from "next/server";
import { failureResponse, serverError } from "@/lib/http";
import { listAvailableSlots } from "@/lib/reservations";
import { readStore } from "@/lib/store";

export async function GET(request: Request) {
  await connection();
  try {
    const params = new URL(request.url).searchParams;
    const date = params.get("date") ?? "";
    const partySize = Number(params.get("partySize"));
    const result = listAvailableSlots(await readStore(), { date, partySize }, new Date());
    if (!result.ok) {
      return failureResponse(result);
    }
    return Response.json({ date, partySize, slots: result.value });
  } catch (error) {
    return serverError("GET /api/slots failed", error);
  }
}
