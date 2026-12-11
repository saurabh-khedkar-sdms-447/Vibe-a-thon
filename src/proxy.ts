import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth-core";

function safeNext(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/login")) return "/host";
  return path;
}

/** Missing session: pages go to login, host APIs get 401. The route helper still checks expiry and role. */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const session = request.cookies.get(SESSION_COOKIE)?.value;
  if (session) return NextResponse.next();

  if (path.startsWith("/api/host")) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("next", safeNext(path));
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/host", "/host/:path*", "/staff/:path*", "/api/host", "/api/host/:path*"],
};
