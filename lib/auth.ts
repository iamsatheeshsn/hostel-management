import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { queryOne } from "./db";
import { HOME, SESSION_COOKIE, verifySession, type Role, type Session } from "./session";

/**
 * The signed-in person, or null. Sessions don't time out (see lib/session.ts), so the account is
 * also checked here: someone whose account was deactivated or removed, or moved to another portal,
 * is treated as signed out.
 * Cached per request, so the check runs once however many times it is called.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const store = await cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  // A role change that moves someone to another portal also signs them out (they sign in on the new portal)
  const user = await queryOne<{ status: string; role: string }>("SELECT status, role FROM users WHERE id = ?", [session.uid]);
  return user?.status === "active" && user.role === session.role ? session : null;
});

/** Returns the session or redirects to login / the user's own portal. */
export async function requireRole(...roles: Role[]): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (roles.length && !roles.includes(session.role)) redirect(HOME[session.role]);
  return session;
}
