import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { HOME, SESSION_COOKIE, verifySession, type Role, type Session } from "./session";

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}

/** Returns the session or redirects to login / the user's own portal. */
export async function requireRole(...roles: Role[]): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (roles.length && !roles.includes(session.role)) redirect(HOME[session.role]);
  return session;
}
