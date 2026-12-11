import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSession, safeReturnPath, SESSION_COOKIE, type StaffSession } from "./auth-core";

export {
  clearSessionCookie,
  createSession,
  destroySession,
  insertExpiredSession,
  isStaff,
  login,
  readSession,
  requireStaff,
  safeReturnPath,
  sessionCookie,
  SESSION_COOKIE,
  SESSION_HOURS,
  tokenFromRequest,
} from "./auth-core";
export type { StaffRole, StaffSession } from "./auth-core";

export async function requireStaffPage(nextPath: string): Promise<StaffSession> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = readSession(token, new Date());
  if (!session) redirect(`/login?next=${encodeURIComponent(safeReturnPath(nextPath))}`);
  return session;
}
