"use server";

import { setUserPhoto } from "@/lib/user-photo";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { execute, isDuplicate, queryOne } from "@/lib/db";
import { audit } from "@/lib/audit";
import { str, type FormState } from "@/lib/utils";

export type PasswordState = (FormState & { password?: string; name?: string }) | null;

const generate = () => crypto.randomBytes(6).toString("base64url");

export async function createStaffAction(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  const session = await requireRole("admin");
  const name = str(form, "name");
  const email = str(form, "email").toLowerCase();
  const mobile = str(form, "mobile");
  const role = str(form, "role");
  const errors: Record<string, string> = {};
  if (name.length < 2) errors.name = "Enter a name.";
  if (!/^\S+@\S+\.\S+$/.test(email)) errors.email = "Enter a valid email.";
  if (mobile && !/^[6-9]\d{9}$/.test(mobile)) errors.mobile = "Enter a 10-digit mobile number.";
  if (!["admin", "warden", "canteen", "staff", "asset"].includes(role)) errors.role = "Choose a role.";
  if (Object.keys(errors).length) return { errors };

  const password = generate();
  let photoError: string | null = null;
  try {
    const r = await execute(
      "INSERT INTO users (name, email, mobile, password_hash, role, must_change_password) VALUES (?, ?, ?, ?, ?, 1)",
      [name, email, mobile || null, await bcrypt.hash(password, 10), role]
    );
    await audit(session.uid, "create", "user", r.insertId, { role, email });
    photoError = await setUserPhoto(r.insertId, form, session.uid);
  } catch (err) {
    if (isDuplicate(err, "uq_users_email")) return { errors: { email: "This email is already used." } };
    if (isDuplicate(err, "uq_users_mobile")) return { errors: { mobile: "This mobile is already used." } };
    throw err;
  }
  revalidatePath("/admin/users");
  return { ok: true, message: photoError ? `${name} can now sign in. The photo wasn't saved (${photoError}); add it with the Photo button.` : `${name} can now sign in.`, password, name };
}

export async function resetPasswordAction(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  const session = await requireRole("admin");
  const id = Number(str(form, "id"));
  const user = await queryOne<{ name: string; role: string }>("SELECT name, role FROM users WHERE id = ?", [id]);
  if (!user) return { message: "User not found." };
  const password = generate();
  await execute("UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?", [await bcrypt.hash(password, 10), id]);
  await execute("DELETE FROM login_history WHERE user_id = ? AND success = 0", [id]);
  await audit(session.uid, "reset_password", "user", id);
  return { ok: true, message: `New temporary password for ${user.name}.`, password, name: user.name };
}

export async function toggleUserAction(form: FormData) {
  const session = await requireRole("admin");
  const id = Number(str(form, "id"));
  if (id === session.uid) return;
  await execute("UPDATE users SET status = IF(status = 'active', 'inactive', 'active') WHERE id = ? AND role IN ('admin','warden','canteen','staff','asset')", [id]);
  await audit(session.uid, "toggle_status", "user", id);
  revalidatePath("/admin/users");
}
