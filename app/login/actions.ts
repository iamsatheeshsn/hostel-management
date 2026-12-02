"use server";

import { verifyCaptcha } from "@/lib/captcha";
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { execute, queryOne } from "@/lib/db";
import { FIRST_PASSWORD_PATH, HOME, loginPath, ROLES, SESSION_COOKIE, sessionCookie, signSession, type Role } from "@/lib/session";
import { PORTALS } from "@/lib/portals";
import { getSession } from "@/lib/auth";
import { str, type FormState } from "@/lib/utils";

const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;

type UserRow = { id: number; name: string; role: Role; status: string; password_hash: string; must_change_password: number };

export async function loginAction(_prev: FormState, form: FormData): Promise<FormState> {
  const identifier = str(form, "identifier").toLowerCase();
  const password = str(form, "password");
  const next = str(form, "next");
  const portalRaw = str(form, "portal");
  const portal = ROLES.includes(portalRaw as Role) ? (portalRaw as Role) : null;
  if (!identifier || !password) return { message: "Enter your email or mobile number and password." };

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || null;
  const ua = (h.get("user-agent") ?? "").slice(0, 255);

  // The student and parent apps have no captcha; every other portal's sign-in has the
  // "I'm not a robot" check (off until keys are set)
  const appPortal = portal === "student" || portal === "parent";
  if (!appPortal && !(await verifyCaptcha(str(form, "g-recaptcha-response") || null, ip))) {
    return { message: "Please tick “I'm not a robot” and try again." };
  }

  const recent = await queryOne<{ n: number }>(
    "SELECT COUNT(*) AS n FROM login_history WHERE identifier = ? AND success = 0 AND created_at > NOW() - INTERVAL ? MINUTE",
    [identifier, LOCK_MINUTES]
  );
  if ((recent?.n ?? 0) >= MAX_FAILURES) {
    return { message: `Too many failed attempts. Please try again in ${LOCK_MINUTES} minutes.` };
  }

  const user = await queryOne<UserRow>(
    "SELECT id, name, role, status, password_hash, must_change_password FROM users WHERE email = ? OR mobile = ? LIMIT 1",
    [identifier, identifier]
  );
  // The student and parent apps have no captcha, so other accounts can't be tried there (not even their password)
  const blocked = appPortal && !!user && user.role !== portal;
  const passwordOk = !!user && !blocked && user.status === "active" && (await bcrypt.compare(password, user.password_hash));
  // Each portal has its own sign-in page: an account only signs in on its own portal.
  const wrongPortal = passwordOk && !!portal && user!.role !== portal;
  const ok = passwordOk && !wrongPortal;
  await execute("INSERT INTO login_history (user_id, identifier, success, ip, user_agent) VALUES (?, ?, ?, ?, ?)", [
    user?.id ?? null,
    identifier,
    ok ? 1 : 0,
    ip,
    ua,
  ]);
  if (wrongPortal && user) {
    return { message: `This is the ${PORTALS[portal!].title} sign-in. Your account belongs to the ${PORTALS[user.role].title}: please sign in at ${loginPath(user.role)}.` };
  }
  if (!ok || !user) {
    if (user && user.status !== "active") return { message: "This account is inactive. Please contact the hostel office." };
    return { message: "The email/mobile or password is incorrect." };
  }

  await execute("UPDATE users SET last_login_at = NOW() WHERE id = ?", [user.id]);
  // Signed in with a temporary password (new account or reset by the office): choose your own first
  const mustChange = Number(user.must_change_password) === 1;
  const token = await signSession({ uid: user.id, role: user.role, name: user.name, mustChange });
  (await cookies()).set(sessionCookie(token));

  const home = HOME[user.role];
  const dest = next && next.startsWith(home) ? next : home;
  redirect(mustChange ? `${FIRST_PASSWORD_PATH}?next=${encodeURIComponent(dest)}` : dest);
}

export async function logoutAction() {
  const session = await getSession();
  (await cookies()).delete(SESSION_COOKIE);
  redirect(session ? loginPath(session.role) : "/login");
}

export async function changePasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) redirect("/login");
  const current = str(form, "current");
  const next = str(form, "new");
  const confirm = str(form, "confirm");
  const errors: Record<string, string> = {};
  if (!current) errors.current = "Enter your current password.";
  if (next.length < 8) errors.new = "Use at least 8 characters.";
  else if (!/[A-Za-z]/.test(next) || !/\d/.test(next)) errors.new = "Include at least one letter and one number.";
  if (next !== confirm) errors.confirm = "Passwords do not match.";
  if (Object.keys(errors).length) return { errors };

  const user = await queryOne<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", [session.uid]);
  if (!user || !(await bcrypt.compare(current, user.password_hash))) return { errors: { current: "Current password is incorrect." } };
  await execute("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?", [await bcrypt.hash(next, 10), session.uid]);
  return { ok: true, message: "Your password has been changed." };
}
