import type { ErrorCode, Failure } from "./reservations";

const MAX_BODY_BYTES = 10_000;

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  invalid: 400,
  not_found: 404,
  conflict: 409,
};

export function errorResponse(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

export function failureResponse(failure: Failure): Response {
  return errorResponse(STATUS_BY_CODE[failure.code], failure.error);
}

export function serverError(context: string, error: unknown): Response {
  console.error(context, error);
  return errorResponse(500, "Something went wrong. Please try again.");
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    return true;
  }
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

/** Parses a small same-origin JSON object body, or returns the error response to send. */
export async function readJsonBody(
  request: Request,
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; response: Response }> {
  if (!isSameOrigin(request)) {
    return { ok: false, response: errorResponse(403, "Cross-site requests are not allowed.") };
  }
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
    return { ok: false, response: errorResponse(415, "Send JSON.") };
  }
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return { ok: false, response: errorResponse(413, "Request is too large.") };
  }
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("not an object");
    }
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, response: errorResponse(400, "Request body must be a JSON object.") };
  }
}

export function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function asInt(value: unknown): number {
  const n = typeof value === "number" ? value : Number(asString(value));
  return Number.isFinite(n) ? n : Number.NaN;
}
