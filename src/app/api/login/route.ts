import { login, safeReturnPath, sessionCookie, SESSION_HOURS } from "@/lib/auth-core";
import { asString, errorResponse, readJsonBody, serverError } from "@/lib/http";

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const username = asString(parsed.body.username);
  const password = asString(parsed.body.password);
  if (!username || !password) return errorResponse(400, "Enter a username and password.");
  try {
    const result = login(username, password, new Date());
    if (!result.ok) return errorResponse(result.status, result.error);
    return Response.json(
      { role: result.role, next: safeReturnPath(asString(parsed.body.next)) },
      { headers: { "Set-Cookie": sessionCookie(result.token, SESSION_HOURS * 60 * 60) } },
    );
  } catch (error) {
    return serverError("POST /api/login failed", error);
  }
}
