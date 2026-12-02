"use server";

import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { execute, queryOne } from "@/lib/db";
import { HOME, sessionCookie, signSession } from "@/lib/session";
import { str, type FormState } from "@/lib/utils";

/**
 * First sign-in with a temporary password (a new account, or one the hostel office reset): the person
 * chooses their own password, the flag is cleared, and they continue to their portal or app.
 */
export async function firstPasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) redirect("/login");
  const next = str(form, "new");
  const confirm = str(form, "confirm");
  const errors: Record<string, string> = {};
  if (next.length < 8) errors.new = "Use at least 8 characters.";
  else if (!/[A-Za-z]/.test(next) || !/\d/.test(next)) errors.new = "Include at least one letter and one number.";
  if (next !== confirm) errors.confirm = "Passwords do not match.";
  if (Object.keys(errors).length) return { errors };

  const user = await queryOne<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", [session.uid]);
  if (!user) redirect("/login");
  if (await bcrypt.compare(next, user.password_hash)) return { errors: { new: "Choose a new password, not the temporary one." } };

  await execute("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?", [await bcrypt.hash(next, 10), session.uid]);
  await audit(session.uid, "set_own_password", "user", session.uid);
  // A fresh session without the "choose a password" mark
  (await cookies()).set(sessionCookie(await signSession({ uid: session.uid, role: session.role, name: session.name })));

  const home = HOME[session.role];
  const dest = str(form, "next");
  redirect(dest.startsWith(home) ? dest : home);
}
