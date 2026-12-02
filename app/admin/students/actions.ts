"use server";

import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAction } from "@/lib/rbac";
import { execute, isDuplicate, queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { allocateBed, DomainError, releaseBed, vacateStudent } from "@/lib/hostel";
import { str, today, type FormState } from "@/lib/utils";
import { checkStudentMasters, duplicateMessage, insertStudent, parseStudentForm as parse, zodErrors } from "@/lib/student-core";
import { checkStudentExtras, isValidMaster, saveStudentExtras } from "@/lib/masters";
import { applyStudentPhoto, takePhoto } from "@/lib/student-photo";
import { deleteUpload } from "@/lib/uploads";


/** Extra drop-downs (custom masters) submitted with the form, for re-showing after an error. */
const extraValues = (form: FormData) => Object.fromEntries([...form.keys()].filter((k) => k.startsWith("x_")).map((k) => [k, String(form.get(k) ?? "")]));

export async function createStudentAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("students", "add");
  const { raw, result: parsed } = parse(form);
  if (!parsed.success) return { message: "Please fix the highlighted fields.", errors: zodErrors(parsed.error), values: raw };
  const d = parsed.data;
  const masterErrors = { ...(await checkStudentMasters(d)), ...(await checkStudentExtras(form)) };
  if (Object.keys(masterErrors).length) return { message: "Please fix the highlighted fields.", errors: masterErrors, values: { ...raw, ...extraValues(form) } };
  const photo = await takePhoto(form);
  if (photo.error) return { message: "Please fix the highlighted fields.", errors: { photo: photo.error }, values: { ...raw, ...extraValues(form) } };

  let studentId: number;
  try {
    studentId = await insertStudent(d, session.uid);
    await saveStudentExtras(studentId, form, false);
    await applyStudentPhoto(studentId, photo);
  } catch (err) {
    await deleteUpload(photo.path);
    const dup = duplicateMessage(err);
    if (dup) return { message: "Please fix the highlighted fields.", ...dup, values: raw };
    throw err;
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/students/${studentId}?created=1`);
}

export async function updateStudentAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("students", "edit");
  const id = Number(str(form, "id"));
  const { raw, result: parsed } = parse(form);
  if (!parsed.success) return { message: "Please fix the highlighted fields.", errors: zodErrors(parsed.error), values: raw };
  const d = parsed.data;
  const current = await queryOne<{ user_id: number; gender: string; course: string | null; department: string | null }>("SELECT user_id, gender, course, department FROM students WHERE id = ?", [id]);
  if (!current) return { message: "Student not found.", values: raw };
  const masterErrors = { ...(await checkStudentMasters(d, current)), ...(await saveStudentExtras(id, form, true, true)) };
  if (Object.keys(masterErrors).length) return { message: "Please fix the highlighted fields.", errors: masterErrors, values: { ...raw, ...extraValues(form) } };
  if (current.gender !== d.gender) {
    const alloc = await queryOne<{ id: number }>("SELECT id FROM room_allocations WHERE student_id = ? AND end_date IS NULL", [id]);
    if (alloc) return { errors: { gender: "Release the student's room before changing gender." }, values: raw };
  }
  const photo = await takePhoto(form);
  if (photo.error) return { message: "Please fix the highlighted fields.", errors: { photo: photo.error }, values: { ...raw, ...extraValues(form) } };

  try {
    await transaction(async (conn) => {
      await execute(
        `UPDATE students SET reg_no=?, full_name=?, gender=?, dob=?, course=?, department=?, year_of_study=?, mobile=?, email=?,
           address=?, blood_group=?, food_preference=?, allergies=?, joined_on=? WHERE id=?`,
        [d.reg_no, d.full_name, d.gender, d.dob || null, d.course || null, d.department || null,
          d.year_of_study === "" ? null : d.year_of_study, d.mobile, d.email, d.address || null, d.blood_group || null,
          d.food_preference, d.allergies || null, d.joined_on, id],
        conn
      );
      await execute("UPDATE users SET name=?, email=?, mobile=? WHERE id=?", [d.full_name, d.email, d.mobile, current.user_id], conn);
      const parent = await queryOne<{ id: number; user_id: number | null }>(
        "SELECT p.id, p.user_id FROM parents p JOIN student_parents sp ON sp.parent_id = p.id WHERE sp.student_id = ? ORDER BY sp.is_primary DESC LIMIT 1",
        [id],
        conn
      );
      if (parent) {
        await execute("UPDATE parents SET name=?, relation=?, mobile=?, whatsapp=?, email=? WHERE id=?",
          [d.parent_name, d.parent_relation, d.parent_mobile, d.parent_whatsapp || d.parent_mobile, d.parent_email || null, parent.id], conn);
        if (parent.user_id) {
          await execute("UPDATE users SET name=?, mobile=?, email=? WHERE id=?", [d.parent_name, d.parent_mobile, d.parent_email || null, parent.user_id], conn);
        }
      }
      await audit(session.uid, "update", "student", id, { name: d.full_name }, conn);
    });
  } catch (err) {
    await deleteUpload(photo.path);
    if (isDuplicate(err, "uq_parents_mobile")) return { message: "Please fix the highlighted fields.", errors: { parent_mobile: "This number belongs to another parent." }, values: raw };
    const dup = duplicateMessage(err);
    if (dup) return { message: "Please fix the highlighted fields.", ...dup, values: raw };
    if (isDuplicate(err)) return { message: "The parent's mobile or email is already used by another account.", values: raw };
    throw err;
  }
  await saveStudentExtras(id, form);
  await applyStudentPhoto(id, photo);
  revalidatePath("/admin", "layout");
  redirect(`/admin/students/${id}?updated=1`);
}

export async function allocateAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("rooms", "edit");
  const studentId = Number(str(form, "student_id"));
  const bedId = Number(str(form, "bed_id"));
  const date = str(form, "date") || today();
  if (!studentId) return { message: "Choose a student." };
  if (!bedId) return { message: "Choose a bed." };
  try {
    const r = await allocateBed(studentId, bedId, date, session.uid);
    revalidatePath("/admin", "layout");
    return { ok: true, message: r.transferred ? `Transferred to room ${r.room}.` : `Allocated to room ${r.room}.` };
  } catch (err) {
    if (err instanceof DomainError) return { message: err.message };
    if (isDuplicate(err)) return { message: "That bed or student was just allocated by someone else. Please refresh." };
    throw err;
  }
}

export async function releaseAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("rooms", "edit");
  const studentId = Number(str(form, "student_id"));
  const ok = await releaseBed(studentId, str(form, "date") || today(), str(form, "reason") || "Moved out of room", session.uid);
  revalidatePath("/admin", "layout");
  return ok ? { ok: true, message: "Room released." } : { message: "The student has no room to release." };
}

export async function vacateAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("students", "delete");
  const studentId = Number(str(form, "student_id"));
  const date = str(form, "date");
  const reason = str(form, "reason");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { errors: { date: "Choose the leaving date." } };
  if (!(await isValidMaster("exit_reason", reason))) return { errors: { reason: "Choose a reason from the list." } };
  try {
    await vacateStudent(studentId, date, reason, session.uid);
  } catch (err) {
    if (err instanceof DomainError) return { message: err.message };
    throw err;
  }
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Marked as left the hostel. The bed is now free and logins are deactivated." };
}

export async function readmitAction(form: FormData) {
  const session = await requireAction("students", "edit");
  const studentId = Number(str(form, "student_id"));
  await transaction(async (conn) => {
    const s = await queryOne<{ user_id: number }>("SELECT user_id FROM students WHERE id = ? AND status = 'vacated'", [studentId], conn);
    if (!s) return;
    await execute("UPDATE students SET status='active', left_on=NULL, exit_reason=NULL, joined_on=? WHERE id=?", [today(), studentId], conn);
    await execute("UPDATE users SET status='active' WHERE id=?", [s.user_id], conn);
    await execute(
      "UPDATE users SET status='active' WHERE id IN (SELECT p.user_id FROM parents p JOIN student_parents sp ON sp.parent_id = p.id WHERE sp.student_id = ?)",
      [studentId],
      conn
    );
    await audit(session.uid, "readmit", "student", studentId, undefined, conn);
  });
  revalidatePath("/admin", "layout");
}

/** Unlink the student's phone and issue a new QR secret (old phone/screenshots stop working). */
export async function resetDeviceAction(form: FormData) {
  const session = await requireAction("students", "edit");
  const studentId = Number(str(form, "student_id"));
  await execute("UPDATE students SET device_id = NULL, device_bound_at = NULL, qr_salt = ? WHERE id = ?", [crypto.randomBytes(16).toString("hex"), studentId]);
  await audit(session.uid, "reset_device", "student", studentId);
  revalidatePath(`/admin/students/${studentId}`);
}

export type AppPasswordState = { ok?: boolean; message?: string; password?: string; login?: string; name?: string } | null;

/**
 * New temporary password for a student's app login or a linked parent's app login. The office shares it
 * privately; at the next sign-in the person must choose their own (users.must_change_password).
 */
export async function resetAppPasswordAction(_prev: AppPasswordState, form: FormData): Promise<AppPasswordState> {
  const session = await requireAction("students", "edit");
  const studentId = Number(str(form, "student_id"));
  const userId = Number(str(form, "user_id"));
  // Only the student's own login or a parent linked to this student
  const target = await queryOne<{ name: string; role: string; email: string | null; mobile: string | null }>(
    `SELECT u.name, u.role, u.email, u.mobile FROM users u
      WHERE u.id = ? AND (
        (u.role = 'student' AND u.id = (SELECT s.user_id FROM students s WHERE s.id = ?))
        OR (u.role = 'parent' AND u.id IN (SELECT p.user_id FROM parents p JOIN student_parents sp ON sp.parent_id = p.id WHERE sp.student_id = ?)))`,
    [userId, studentId, studentId]
  );
  if (!target) return { message: "This login doesn't belong to this student." };
  const password = crypto.randomBytes(6).toString("base64url");
  await execute("UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?", [await bcrypt.hash(password, 10), userId]);
  // Clear failed attempts so a locked-out person can sign in straight away
  await execute("DELETE FROM login_history WHERE user_id = ? AND success = 0", [userId]);
  await audit(session.uid, target.role === "student" ? "reset_student_password" : "reset_parent_password", "student", studentId, { user_id: userId });
  revalidatePath(`/admin/students/${studentId}`);
  return { ok: true, message: `New temporary password for ${target.name}.`, password, login: target.email ?? target.mobile ?? "", name: target.name };
}
