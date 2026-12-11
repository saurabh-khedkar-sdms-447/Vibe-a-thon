import { connection } from "next/server";
import { serverError } from "@/lib/http";
import { hostView } from "@/lib/reservations";
import { readStore } from "@/lib/store";

export async function GET() {
  await connection();
  try {
    return Response.json(hostView(await readStore(), new Date()));
  } catch (error) {
    return serverError("GET /api/host failed", error);
  }
}
