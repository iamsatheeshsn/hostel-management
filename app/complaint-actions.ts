"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { requireAction } from "@/lib/rbac";
import { execute, isDuplicate, queryOne } from "@/lib/db";
import { audit } from "@/lib/audit";
import { isValidMaster } from "@/lib/masters";
import { myStudent } from "@/lib/student";
import { deleteUpload, formFiles, saveUpload, UploadError } from "@/lib/uploads";
import {
  addComplaintComment,
  canSee,
  ComplaintError,
  createComplaint,
  forwardToTechnician,
  getComplaint,
  resolveComplaint,
  setComplaintStatus,
  studentRespond,
  type ComplaintStatus,
} from "@/lib/complaints";
import type { FormState } from "@/lib/utils";

const str = (form: FormData, k: string) => String(form.get(k) ?? "").trim();
const MAX_STUDENT_PHOTOS = 3;
const MAX_DONE_PHOTOS = 4;

function refresh(id?: number) {
  revalidatePath("/admin/complaints");
  revalidatePath("/warden/complaints");
  revalidatePath("/student/complaints");
  revalidatePath("/admin");
  if (id) {
    revalidatePath(`/admin/complaints/${id}`);
    revalidatePath(`/warden/complaints/${id}`);
    revalidatePath(`/student/complaints/${id}`);
  }
}

/** Saves photos from a form field; on any bad file, removes the ones already saved. */
async function savePhotos(form: FormData, field: string, max: number) {
  const files = formFiles(form, field);
  if (files.length > max) throw new UploadError(`Add at most ${max} photos.`);
  const saved: { path: string; mime: string; size: number; originalName: string }[] = [];
  try {
    for (const f of files) saved.push(await saveUpload(f, "complaints", { imagesOnly: true }));
  } catch (err) {
    await Promise.all(saved.map((s) => deleteUpload(s.path)));
    throw err;
  }
  return saved;
}

// ---------- Student ----------

export async function raiseComplaintAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireRole("student");
  const me = await myStudent(session.uid);
  if (!me || me.status !== "active") return { message: "Only current residents can raise complaints." };

  const values = Object.fromEntries(["category", "title", "description", "where", "location_note", "asset_id", "priority"].map((k) => [k, str(form, k)]));
  const errors: Record<string, string> = {};
  if (!(await isValidMaster("complaint_category", values.category))) errors.category = "Choose what kind of problem it is.";
  if (values.title.length < 3) errors.title = "Say in a few words what is wrong.";
  else if (values.title.length > 120) errors.title = "Keep it under 120 characters.";
  if (values.description.length > 2000) errors.description = "Keep it under 2000 characters.";
  const inRoom = values.where !== "common" && !!me.room_id;
  if (!inRoom && values.location_note.length < 3) errors.location_note = "Say where the problem is (for example, 2nd floor washroom).";
  let assetId: number | null = null;
  if (inRoom && Number(values.asset_id)) {
    const a = await queryOne<{ id: number }>("SELECT id FROM assets WHERE id = ? AND room_id = ?", [Number(values.asset_id), me.room_id]);
    if (!a) errors.asset_id = "That item isn't in your room.";
    else assetId = a.id;
  }
  if (Object.keys(errors).length) return { errors, values };

  let files: Awaited<ReturnType<typeof savePhotos>> = [];
  try {
    files = await savePhotos(form, "photos", MAX_STUDENT_PHOTOS);
  } catch (err) {
    if (err instanceof UploadError) return { errors: { photos: err.message }, values };
    throw err;
  }

  let created: { id: number; ticket: string };
  try {
    created = await createComplaint(
      {
        studentId: me.id,
        roomId: inRoom ? me.room_id : null,
        locationNote: values.location_note.slice(0, 120) || null,
        category: values.category,
        title: values.title,
        description: values.description || null,
        priority: values.priority === "urgent" ? "urgent" : "normal",
        assetId,
        files,
      },
      session.uid
    );
  } catch (err) {
    await Promise.all(files.map((f) => deleteUpload(f.path)));
    throw err;
  }
  refresh();
  redirect(`/student/complaints/${created.id}?new=1`);
}

export async function studentRespondAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireRole("student");
  const id = Number(form.get("id"));
  const action = str(form, "action") as "confirm" | "reopen" | "cancel";
  if (!["confirm", "reopen", "cancel"].includes(action)) return { message: "Unknown action." };
  const reason = str(form, "reason").slice(0, 500) || null;
  try {
    await studentRespond(id, session.uid, action, reason);
  } catch (err) {
    if (err instanceof ComplaintError) return action === "reopen" && !reason ? { errors: { reason: err.message } } : { message: err.message };
    throw err;
  }
  refresh(id);
  const done: Record<typeof action, string> = {
    confirm: "Thanks! The complaint is closed.",
    reopen: "Sent back to the warden. They'll look at it again.",
    cancel: "Complaint cancelled.",
  };
  return { ok: true, message: done[action] };
}

// ---------- Office (admin / warden) ----------

async function officeComplaint(form: FormData) {
  const session = await requireAction("complaints", "edit");
  const id = Number(form.get("id"));
  const c = await getComplaint(id);
  if (!c || !canSee(session, c)) throw new ComplaintError("Complaint not found.");
  return { session, c };
}

export async function complaintStatusAction(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const { session, c } = await officeComplaint(form);
    const to = str(form, "to") as ComplaintStatus;
    if (!["in_review", "in_progress", "rejected"].includes(to)) return { message: "Unknown step." };
    const note = str(form, "note").slice(0, 500) || null;
    if (to === "rejected" && !note) return { errors: { note: "Say why the complaint is not accepted." } };
    await setComplaintStatus(c.id, to, note, session.uid);
    refresh(c.id);
    return { ok: true, message: to === "in_review" ? "Marked as seen. The student has been told." : to === "in_progress" ? "Marked as work started." : "Complaint rejected." };
  } catch (err) {
    if (err instanceof ComplaintError) return { message: err.message };
    throw err;
  }
}

/** Admin / warden comment on a complaint: a message to the student or a staff-only note. */
export async function complaintCommentAction(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const { session, c } = await officeComplaint(form);
    const text = str(form, "comment").slice(0, 500);
    const share = str(form, "visibility") !== "staff";
    if (text.length < 2) return { errors: { comment: "Write a comment." } };
    await addComplaintComment(c.id, text, share, session.uid);
    refresh(c.id);
    return { ok: true, message: share ? "Comment added. The student has been told." : "Staff note added. Only the office and wardens can see it." };
  } catch (err) {
    if (err instanceof ComplaintError) return { message: err.message };
    throw err;
  }
}

export async function forwardComplaintAction(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const { session, c } = await officeComplaint(form);
    const techId = Number(form.get("technician_id"));
    if (!techId) return { errors: { technician_id: "Choose a technician." }, values: { note: str(form, "note") } };
    const res = await forwardToTechnician(c.id, techId, str(form, "note").slice(0, 500) || null, { uid: session.uid, name: session.name });
    refresh(c.id);
    if (res.status === "sent") return { ok: true, message: `Emailed ${res.technician.name} (${res.technician.email}).` };
    return {
      ok: true,
      message:
        res.status === "not_set_up"
          ? `Assigned to ${res.technician.name}, but email isn't set up on this server. Use the email or WhatsApp buttons below to send it yourself.`
          : `Assigned to ${res.technician.name}, but the email failed (${res.error ?? "unknown error"}). Use the buttons below to send it yourself.`,
    };
  } catch (err) {
    if (err instanceof ComplaintError) return { message: err.message };
    throw err;
  }
}

export async function resolveComplaintAction(_prev: FormState, form: FormData): Promise<FormState> {
  let saved: Awaited<ReturnType<typeof savePhotos>> = [];
  try {
    const { session, c } = await officeComplaint(form);
    const note = str(form, "note").slice(0, 500);
    if (note.length < 3) return { errors: { note: "Say what was done (for example, replaced the fan regulator)." }, values: { note } };
    try {
      saved = await savePhotos(form, "photos", MAX_DONE_PHOTOS);
    } catch (err) {
      if (err instanceof UploadError) return { errors: { photos: err.message }, values: { note } };
      throw err;
    }
    await resolveComplaint(c.id, note, saved, session.uid);
    refresh(c.id);
    return { ok: true, message: "Marked as done. The student has been asked to confirm." };
  } catch (err) {
    await Promise.all(saved.map((s) => deleteUpload(s.path)));
    if (err instanceof ComplaintError) return { message: err.message };
    throw err;
  }
}

// ---------- Technicians (admin) ----------

export async function saveTechnicianAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("complaints", Number(form.get("id")) ? "edit" : "add");
  const id = Number(form.get("id")) || null;
  const values = { name: str(form, "name"), trade: str(form, "trade"), email: str(form, "email").toLowerCase(), phone: str(form, "phone"), is_active: form.get("is_active") === "on" ? "1" : "0" };
  const errors: Record<string, string> = {};
  if (values.name.length < 2) errors.name = "Enter the technician's name.";
  if (!(await isValidMaster("complaint_category", values.trade))) errors.trade = "Choose their trade.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.email = "Enter a valid email address. Complaints are forwarded to it.";
  if (values.phone && !/^\+?[0-9 ]{10,15}$/.test(values.phone)) errors.phone = "Enter a 10-digit mobile number.";
  if (Object.keys(errors).length) return { errors, values };
  const phone = values.phone.replace(/\s/g, "") || null;
  try {
    if (id) {
      await execute("UPDATE technicians SET name = ?, trade = ?, email = ?, phone = ?, is_active = ? WHERE id = ?", [values.name, values.trade, values.email, phone, values.is_active === "1" ? 1 : 0, id]);
      await audit(session.uid, "update", "technician", id, { name: values.name });
    } else {
      const r = await execute("INSERT INTO technicians (name, trade, email, phone, is_active) VALUES (?, ?, ?, ?, 1)", [values.name, values.trade, values.email, phone]);
      await audit(session.uid, "create", "technician", r.insertId, { name: values.name });
    }
  } catch (err) {
    if (isDuplicate(err)) return { errors: { email: "A technician with this email already exists." }, values };
    throw err;
  }
  revalidatePath("/admin/complaints/technicians");
  return { ok: true, message: id ? "Technician updated." : "Technician added." };
}

export async function deleteTechnicianAction(form: FormData) {
  const session = await requireAction("complaints", "delete");
  const id = Number(form.get("id"));
  const used = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM complaints WHERE technician_id = ?", [id]);
  if (Number(used?.n) > 0) {
    // Keep the history: switch off instead of deleting
    await execute("UPDATE technicians SET is_active = 0 WHERE id = ?", [id]);
    await audit(session.uid, "deactivate", "technician", id, {});
  } else {
    await execute("DELETE FROM technicians WHERE id = ?", [id]);
    await audit(session.uid, "delete", "technician", id, {});
  }
  revalidatePath("/admin/complaints/technicians");
}
