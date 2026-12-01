"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { requireAction, requireAnyAction } from "@/lib/rbac";
import { execute, queryOne } from "@/lib/db";
import { audit } from "@/lib/audit";
import { DomainError } from "@/lib/hostel";
import { cancelLeave, checkIn, checkOut, decideExtension, decideLeave, requestExtension, submitLeave } from "@/lib/leave";
import { isValidMaster } from "@/lib/masters";
import { processQueue } from "@/lib/notify";
import { str, type FormState } from "@/lib/utils";

const DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const toSql = (v: string) => `${v.replace("T", " ")}:00`;

async function run(fn: () => Promise<unknown>, ok: string): Promise<FormState> {
  try {
    await fn();
  } catch (err) {
    if (err instanceof DomainError) return { message: err.message };
    throw err;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: ok };
}

async function myStudentId(userId: number) {
  const s = await queryOne<{ id: number; status: string }>("SELECT id, status FROM students WHERE user_id = ?", [userId]);
  if (!s || !["active", "on_leave"].includes(s.status)) throw new DomainError("Only current residents can request leave.");
  return s.id;
}

// ---------- Student ----------

export async function submitLeaveAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireRole("student");
  const type = str(form, "leave_type");
  const from = str(form, "from_at");
  const to = str(form, "to_at");
  const reason = str(form, "reason");
  const errors: Record<string, string> = {};
  if (!(await isValidMaster("leave_type", type))) errors.leave_type = "Choose the type of leave.";
  if (!DT.test(from)) errors.from_at = "Choose when you leave.";
  if (!DT.test(to)) errors.to_at = "Choose when you'll be back.";
  else if (DT.test(from) && to <= from) errors.to_at = "Return must be after leaving.";
  // Allow a few hours of slack (e.g. request made just after leaving); reject clearly past dates
  if (DT.test(from) && new Date(from).getTime() < Date.now() - 6 * 3600_000) errors.from_at = "This time has already passed.";
  if (reason.length < 3) errors.reason = "Tell the hostel why you're going.";
  const contact = str(form, "contact_phone");
  if (contact && !/^[6-9]\d{9}$/.test(contact)) errors.contact_phone = "Enter a 10-digit mobile number.";
  if (Object.keys(errors).length) return { message: "Please fix the highlighted fields.", errors, values: Object.fromEntries(["leave_type", "from_at", "to_at", "reason", "destination", "contact_phone"].map((k) => [k, str(form, k)])) };
  return run(async () => {
    const sid = await myStudentId(session.uid);
    await submitLeave(sid, session.uid, { type, fromAt: toSql(from), toAt: toSql(to), reason: reason.slice(0, 255), destination: str(form, "destination").slice(0, 120), contact });
  }, "Request sent. Your parent has been informed, and the office will reply soon.");
}

export async function cancelLeaveAction(form: FormData) {
  const session = await requireRole("student");
  const sid = await myStudentId(session.uid);
  await cancelLeave(Number(str(form, "id")), sid, session.uid).catch((e) => {
    if (!(e instanceof DomainError)) throw e;
  });
  revalidatePath("/", "layout");
}

export async function extendLeaveAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireRole("student");
  const to = str(form, "ext_to_at");
  const reason = str(form, "ext_reason");
  if (!DT.test(to)) return { errors: { ext_to_at: "Choose the new return time." } };
  if (reason.length < 3) return { errors: { ext_reason: "Give a reason." } };
  return run(async () => {
    const sid = await myStudentId(session.uid);
    await requestExtension(Number(str(form, "id")), sid, toSql(to), reason.slice(0, 255), session.uid);
  }, "Extension requested.");
}

// ---------- Admin ----------

export async function decideLeaveAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("leave", "edit");
  const approve = str(form, "decision") === "approve";
  const note = str(form, "note").slice(0, 255);
  if (!approve && note.length < 3) return { errors: { note: "Tell the student why it's rejected." } };
  return run(() => decideLeave(Number(str(form, "id")), approve, note, session.uid), approve ? "Approved. Student and parent informed." : "Rejected. Student and parent informed.");
}

export async function decideExtensionAction(form: FormData) {
  const session = await requireAction("leave", "edit");
  await decideExtension(Number(str(form, "id")), str(form, "decision") === "approve", session.uid).catch((e) => {
    if (!(e instanceof DomainError)) throw e;
  });
  revalidatePath("/", "layout");
}

// ---------- Warden / admin: movement ----------

export async function checkOutAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("leave", "add");
  const leaveId = Number(str(form, "leave_id")) || null;
  return run(() => checkOut(Number(str(form, "student_id")), leaveId, str(form, "note").slice(0, 255), session.uid), "Checked out. Parent informed.");
}

export async function checkInAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("leave", "add");
  return run(() => checkIn(Number(str(form, "student_id")), str(form, "note").slice(0, 255), session.uid), "Checked in. Parent informed.");
}

// ---------- Parent ----------

export async function acknowledgeLeaveAction(form: FormData) {
  const session = await requireRole("parent");
  const id = Number(str(form, "id"));
  await execute(
    `UPDATE leave_requests l SET l.parent_ack_at = NOW()
      WHERE l.id = ? AND l.parent_ack_at IS NULL AND l.student_id IN
        (SELECT sp.student_id FROM student_parents sp JOIN parents p ON p.id = sp.parent_id WHERE p.user_id = ?)`,
    [id, session.uid]
  );
  await audit(session.uid, "acknowledge", "leave", id);
  revalidatePath("/", "layout");
}

// ---------- Notifications ----------

export async function markWhatsappSentAction(id: number) {
  const session = await requireAnyAction(["whatsapp", "edit"], ["notifications", "edit"]);
  await execute("UPDATE notifications SET status = 'sent', sent_at = NOW(), sent_by = ? WHERE id = ? AND channel = 'whatsapp' AND status = 'manual'", [session.uid, id]);
  revalidatePath("/", "layout");
}

export async function skipWhatsappAction(form: FormData) {
  const session = await requireAnyAction(["whatsapp", "edit"], ["notifications", "edit"]);
  await execute("UPDATE notifications SET status = 'skipped', error = 'Dismissed by staff', sent_by = ? WHERE id = ? AND channel = 'whatsapp' AND status = 'manual'", [session.uid, Number(str(form, "id"))]);
  revalidatePath("/", "layout");
}

export async function retryNotificationAction(form: FormData) {
  await requireAction("notifications", "edit");
  await execute("UPDATE notifications SET status = 'queued', attempts = 0, error = NULL WHERE id = ? AND status IN ('failed','skipped') AND channel <> 'inapp'", [Number(str(form, "id"))]);
  await processQueue();
  revalidatePath("/admin/notifications");
}

export async function markAllReadAction() {
  const session = await requireRole("admin", "warden", "canteen", "staff", "student", "parent");
  await execute("UPDATE notifications SET read_at = NOW() WHERE recipient_user_id = ? AND channel = 'inapp' AND read_at IS NULL", [session.uid]);
  revalidatePath("/", "layout");
}

/** Search current residents who are in the hostel (for unplanned exits). */
export async function searchResidentsAction(q: string) {
  await requireAnyAction(["leave", "view"], ["students", "view"]);
  const like = `%${q.trim().slice(0, 40)}%`;
  const { query } = await import("@/lib/db");
  return query<{ id: number; full_name: string; reg_no: string; room_number: string | null }>(
    `SELECT s.id, s.full_name, s.reg_no, r.room_number FROM students s
       LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL LEFT JOIN rooms r ON r.id = ra.room_id
      WHERE s.status IN ('active','on_leave') AND s.out_since IS NULL AND (s.full_name LIKE ? OR s.reg_no LIKE ? OR r.room_number LIKE ?)
      ORDER BY s.full_name LIMIT 8`,
    [like, like, like]
  );
}
