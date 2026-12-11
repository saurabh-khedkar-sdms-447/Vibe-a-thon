import { clearSessionCookie, destroySession, tokenFromRequest } from "@/lib/auth-core";
import { readJsonBody, serverError } from "@/lib/http";

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  try {
    destroySession(tokenFromRequest(request));
    return Response.json({ ok: true }, { headers: { "Set-Cookie": clearSessionCookie() } });
  } catch (error) {
    return serverError("POST /api/logout failed", error);
  }
}
