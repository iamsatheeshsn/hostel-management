import type { PoolConnection } from "mysql2/promise";
import { execute, query, queryOne, transaction } from "./db";
import { audit } from "./audit";
import { notify, sendEmailNow } from "./notify";
import { getSettings } from "./settings";
import { readUpload } from "./uploads";
import type { Session } from "./session";
import type { Tone } from "@/components/ui/badge";

export class ComplaintError extends Error {}

export type ComplaintStatus = "submitted" | "in_review" | "assigned" | "in_progress" | "resolved" | "closed" | "rejected" | "cancelled";

/** How each status is shown to the office and to the student. */
export const COMPLAINT_STATUS: Record<ComplaintStatus, { label: string; student: string; tone: Tone }> = {
  submitted: { label: "New", student: "Submitted", tone: "sky" },
  in_review: { label: "Seen", student: "Seen by the warden", tone: "violet" },
  assigned: { label: "With technician", student: "Sent to a technician", tone: "amber" },
  in_progress: { label: "Work started", student: "Work started", tone: "amber" },
  resolved: { label: "Done · awaiting student", student: "Done: please confirm", tone: "green" },
  closed: { label: "Closed", student: "Closed", tone: "slate" },
  rejected: { label: "Rejected", student: "Not accepted", tone: "rose" },
  cancelled: { label: "Cancelled", student: "Cancelled", tone: "slate" },
};

export const OPEN_STATUSES: ComplaintStatus[] = ["submitted", "in_review", "assigned", "in_progress"];

/** Office actions allowed from each status. */
const NEXT: Record<ComplaintStatus, ComplaintStatus[]> = {
  submitted: ["in_review", "assigned", "rejected"],
  in_review: ["assigned", "in_progress", "resolved", "rejected"],
  assigned: ["assigned", "in_progress", "resolved", "rejected"],
  in_progress: ["assigned", "resolved", "rejected"],
  resolved: [],
  closed: [],
  rejected: [],
  cancelled: [],
};
export const canMoveTo = (from: ComplaintStatus, to: ComplaintStatus) => NEXT[from]?.includes(to) ?? false;

export type ComplaintRow = {
  id: number;
  ticket_no: string;
  student_id: number;
  student: string;
  reg_no: string;
  student_mobile: string;
  student_user_id: number;
  room_id: number | null;
  room_number: string | null;
  block_name: string | null;
  block_warden_id: number | null;
  location_note: string | null;
  category: string;
  title: string;
  description: string | null;
  priority: "normal" | "urgent";
  asset_id: number | null;
  asset_no: string | null;
  asset_type: string | null;
  status: ComplaintStatus;
  technician_id: number | null;
  technician: string | null;
  technician_email: string | null;
  technician_phone: string | null;
  assigned_at: string | null;
  resolution_note: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  reopen_count: number;
  created_at: string;
  updated_at: string;
};

export const COMPLAINT_SELECT = `SELECT c.id, c.ticket_no, c.student_id, s.full_name AS student, s.reg_no, s.mobile AS student_mobile, s.user_id AS student_user_id,
    c.room_id, r.room_number, b.name AS block_name, b.warden_user_id AS block_warden_id, c.location_note, c.category, c.title, c.description, c.priority,
    c.asset_id, a.asset_no, at.name AS asset_type, c.status, c.technician_id, t.name AS technician, t.email AS technician_email, t.phone AS technician_phone,
    c.assigned_at, c.resolution_note, c.resolved_at, c.closed_at, c.reopen_count, c.created_at, c.updated_at
  FROM complaints c JOIN students s ON s.id = c.student_id
  LEFT JOIN rooms r ON r.id = c.room_id LEFT JOIN blocks b ON b.id = r.block_id
  LEFT JOIN assets a ON a.id = c.asset_id LEFT JOIN asset_types at ON at.id = a.asset_type_id
  LEFT JOIN technicians t ON t.id = c.technician_id`;

/** SQL condition limiting a warden to complaints from their own blocks (and common areas). */
export const WARDEN_SCOPE = "(c.room_id IS NULL OR b.warden_user_id IS NULL OR b.warden_user_id = ?)";

export async function getComplaint(id: number) {
  return queryOne<ComplaintRow>(`${COMPLAINT_SELECT} WHERE c.id = ?`, [id]);
}

/** Can this person see the complaint? Admins: all; wardens: their blocks; students: their own. */
export function canSee(session: Session, c: Pick<ComplaintRow, "room_id" | "block_warden_id" | "student_user_id">) {
  if (session.role === "admin") return true;
  if (session.role === "warden") return !c.room_id || !c.block_warden_id || c.block_warden_id === session.uid;
  if (session.role === "student") return c.student_user_id === session.uid;
  return false;
}

async function addEvent(
  conn: PoolConnection,
  complaintId: number,
  status: string,
  byUser: number | null,
  note?: string | null,
  extra: { technicianId?: number | null; emailStatus?: "sent" | "not_set_up" | "failed" | null } = {}
) {
  await execute("INSERT INTO complaint_events (complaint_id, status, note, technician_id, email_status, by_user_id) VALUES (?, ?, ?, ?, ?, ?)", [
    complaintId,
    status,
    note ?? null,
    extra.technicianId ?? null,
    extra.emailStatus ?? null,
    byUser,
  ], conn);
}

async function nextTicketNo(conn: PoolConnection) {
  const year = new Date().getFullYear();
  const last = await queryOne<{ ticket_no: string }>("SELECT ticket_no FROM complaints WHERE ticket_no LIKE ? ORDER BY id DESC LIMIT 1 FOR UPDATE", [`CMP-${year}-%`], conn);
  const n = last ? Number(last.ticket_no.split("-")[2]) + 1 : 1;
  return `CMP-${year}-${String(n).padStart(4, "0")}`;
}

/** Tells the student what changed (in-app alert). */
async function tellStudent(c: { id: number; student_id: number; ticket_no: string; title: string }, subject: string, text: string) {
  await notify({
    event: "complaint_update",
    studentId: c.student_id,
    toStudent: true,
    subject,
    text: `${c.ticket_no} · ${c.title}\n${text}`,
    links: { student: `/student/complaints/${c.id}` },
  }).catch(() => {});
}

export type NewComplaint = {
  studentId: number;
  roomId: number | null;
  locationNote: string | null;
  category: string;
  title: string;
  description: string | null;
  priority: "normal" | "urgent";
  assetId: number | null;
  files: { path: string; mime: string; size: number; originalName: string }[];
};

export async function createComplaint(d: NewComplaint, byUser: number) {
  const created = await transaction(async (conn) => {
    let ticket = await nextTicketNo(conn);
    let id = 0;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await execute(
          `INSERT INTO complaints (ticket_no, student_id, room_id, location_note, category, title, description, priority, asset_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [ticket, d.studentId, d.roomId, d.locationNote, d.category, d.title, d.description, d.priority, d.assetId],
          conn
        );
        id = r.insertId;
        break;
      } catch (err) {
        if ((err as { code?: string }).code !== "ER_DUP_ENTRY" || attempt === 2) throw err;
        ticket = await nextTicketNo(conn);
      }
    }
    for (const f of d.files) {
      await execute(
        "INSERT INTO complaint_files (complaint_id, kind, file_path, mime, size_bytes, original_name, uploaded_by) VALUES (?, 'report', ?, ?, ?, ?, ?)",
        [id, f.path, f.mime, f.size, f.originalName, byUser],
        conn
      );
    }
    await addEvent(conn, id, "submitted", byUser, null);
    await audit(byUser, "create", "complaint", id, { ticket, title: d.title }, conn);
    return { id, ticket };
  });
  await notify({
    event: "complaint_new",
    studentId: d.studentId,
    toAdmins: true,
    toWardens: true,
    subject: `${d.priority === "urgent" ? "URGENT complaint" : "New complaint"}: ${d.title}`,
    text: `${created.ticket}${d.description ? `\n${d.description}` : ""}`,
    links: { staff: `/admin/complaints/${created.id}` },
  }).catch(() => {});
  return created;
}

/** Office status change without forwarding (seen, work started, rejected). */
export async function setComplaintStatus(id: number, to: ComplaintStatus, note: string | null, byUser: number) {
  const c = await getComplaint(id);
  if (!c) throw new ComplaintError("Complaint not found.");
  if (!canMoveTo(c.status, to) || to === "assigned" || to === "resolved") throw new ComplaintError("That step isn't possible for this complaint right now.");
  if (to === "rejected" && !note) throw new ComplaintError("Say why the complaint is not accepted.");
  await transaction(async (conn) => {
    await execute(`UPDATE complaints SET status = ?${to === "rejected" ? ", closed_at = NOW()" : ""} WHERE id = ?`, [to, id], conn);
    await addEvent(conn, id, to, byUser, note);
    await audit(byUser, "status", "complaint", id, { from: c.status, to }, conn);
  });
  const msg: Partial<Record<ComplaintStatus, string>> = {
    in_review: "The warden has seen your complaint.",
    in_progress: "Work on your complaint has started.",
    rejected: `Your complaint was not accepted.${note ? ` Reason: ${note}` : ""}`,
  };
  if (msg[to]) await tellStudent(c, `Complaint ${COMPLAINT_STATUS[to].student.toLowerCase()}`, msg[to]!);
}

/**
 * A comment from the office (admin / warden) that doesn't change the status. Shared with the student
 * (shown on their complaint and sent as an alert) or kept as a staff-only note.
 */
export async function addComplaintComment(id: number, text: string, shareWithStudent: boolean, byUser: number) {
  const c = await getComplaint(id);
  if (!c) throw new ComplaintError("Complaint not found.");
  await transaction(async (conn) => {
    await addEvent(conn, id, shareWithStudent ? "comment" : "staff_note", byUser, text);
    await audit(byUser, "comment", "complaint", id, { shared: shareWithStudent }, conn);
  });
  if (shareWithStudent) await tellStudent(c, "New message about your complaint", text);
}

/** Event kinds that are comments, not status changes; "staff_note" is never shown to the student. */
export const COMMENT_EVENTS = ["comment", "staff_note"];

export const techSubject = (c: Pick<ComplaintRow, "priority" | "ticket_no" | "title">) => `${c.priority === "urgent" ? "URGENT: " : ""}Hostel complaint ${c.ticket_no}: ${c.title}`;

/** The message a technician gets (by email, or pasted into WhatsApp when email isn't set up). */
export function techMessage(
  c: ComplaintRow,
  o: { technician: string; college?: string | null; category: string; note?: string | null; contact: string; photos?: number }
) {
  const where = (c.room_number ? `Room ${c.room_number}, ${c.block_name}` : "Common area") + (c.location_note ? ` (${c.location_note})` : "");
  return [
    `Hello ${o.technician},`,
    "",
    `Please attend to this complaint at ${o.college || "the hostel"}.`,
    "",
    `Ticket: ${c.ticket_no}${c.priority === "urgent" ? " (URGENT)" : ""}`,
    `Problem: ${c.title}`,
    `Category: ${o.category}`,
    `Where: ${where}`,
    c.asset_no ? `Item: ${c.asset_type} ${c.asset_no}` : null,
    c.description ? `Details: ${c.description}` : null,
    o.note ? `Note from the warden: ${o.note}` : null,
    "",
    `Contact: ${o.contact}`,
    o.photos ? `${o.photos} photo${o.photos > 1 ? "s are" : " is"} attached.` : null,
    "",
    "Thank you.",
  ]
    .filter((l) => l !== null)
    .join("\n");
}

/**
 * Forwards a complaint to a technician by email (with the student's photos attached) and marks it
 * "with technician". If email isn't set up, the step is still recorded so the warden can call instead.
 */
export async function forwardToTechnician(id: number, technicianId: number, note: string | null, by: { uid: number; name: string }) {
  const c = await getComplaint(id);
  if (!c) throw new ComplaintError("Complaint not found.");
  if (!canMoveTo(c.status, "assigned")) throw new ComplaintError("This complaint can't be forwarded now.");
  const tech = await queryOne<{ id: number; name: string; email: string; phone: string | null; is_active: number }>("SELECT id, name, email, phone, is_active FROM technicians WHERE id = ?", [technicianId]);
  if (!tech || !tech.is_active) throw new ComplaintError("Choose a technician.");

  const [settings, files, sender, category] = await Promise.all([
    getSettings(),
    query<{ file_path: string; mime: string; original_name: string }>("SELECT file_path, mime, original_name FROM complaint_files WHERE complaint_id = ? AND kind = 'report' ORDER BY id", [id]),
    queryOne<{ email: string | null; mobile: string | null }>("SELECT email, mobile FROM users WHERE id = ?", [by.uid]),
    queryOne<{ label: string }>("SELECT label FROM master_values WHERE type = 'complaint_category' AND code = ?", [c.category]),
  ]);
  const attachments: { filename: string; content: Buffer; contentType: string }[] = [];
  for (const [i, f] of files.entries()) {
    try {
      attachments.push({ filename: `${c.ticket_no}-photo-${i + 1}.${f.file_path.split(".").pop()}`, content: await readUpload(f.file_path), contentType: f.mime });
    } catch {
      /* a missing file shouldn't stop the email */
    }
  }
  const text = techMessage(c, {
    technician: tech.name,
    college: settings.college_name,
    category: category?.label ?? c.category,
    note,
    contact: [by.name, sender?.mobile, sender?.email].filter(Boolean).join(", "),
    photos: attachments.length,
  });
  const sent = await sendEmailNow({ to: tech.email, subject: techSubject(c), text, replyTo: sender?.email, attachments });

  await transaction(async (conn) => {
    await execute("UPDATE complaints SET status = 'assigned', technician_id = ?, assigned_at = NOW() WHERE id = ?", [tech.id, id], conn);
    await addEvent(conn, id, "assigned", by.uid, note, { technicianId: tech.id, emailStatus: sent.status });
    await audit(by.uid, "forward", "complaint", id, { technician: tech.name, email: sent.status }, conn);
  });
  await tellStudent(c, "Complaint sent to a technician", `${tech.name} has been asked to fix it.`);
  return { ...sent, technician: tech, text };
}

/** Marks the work as done, with the finished-work photos; the student is asked to confirm. */
export async function resolveComplaint(id: number, note: string, files: { path: string; mime: string; size: number; originalName: string }[], byUser: number) {
  const c = await getComplaint(id);
  if (!c) throw new ComplaintError("Complaint not found.");
  if (!canMoveTo(c.status, "resolved")) throw new ComplaintError("This complaint can't be marked done now.");
  await transaction(async (conn) => {
    await execute("UPDATE complaints SET status = 'resolved', resolution_note = ?, resolved_at = NOW(), resolved_by = ? WHERE id = ?", [note, byUser, id], conn);
    for (const f of files) {
      await execute(
        "INSERT INTO complaint_files (complaint_id, kind, file_path, mime, size_bytes, original_name, uploaded_by) VALUES (?, 'completion', ?, ?, ?, ?, ?)",
        [id, f.path, f.mime, f.size, f.originalName, byUser],
        conn
      );
    }
    await addEvent(conn, id, "resolved", byUser, note);
    await audit(byUser, "resolve", "complaint", id, { photos: files.length }, conn);
  });
  await tellStudent(c, "Complaint fixed: please confirm", `${note}\nOpen the app and tap "Fixed" or "Not fixed".`);
}

/** Student actions: confirm the fix, say it isn't fixed (reopens), or cancel a new complaint. */
export async function studentRespond(id: number, studentUserId: number, action: "confirm" | "reopen" | "cancel", reason: string | null) {
  const c = await getComplaint(id);
  if (!c || c.student_user_id !== studentUserId) throw new ComplaintError("Complaint not found.");
  if (action === "cancel") {
    if (c.status !== "submitted" && c.status !== "in_review") throw new ComplaintError("This complaint is already being handled and can't be cancelled.");
    await transaction(async (conn) => {
      await execute("UPDATE complaints SET status = 'cancelled', closed_at = NOW() WHERE id = ?", [id], conn);
      await addEvent(conn, id, "cancelled", studentUserId, reason);
    });
    return;
  }
  if (c.status !== "resolved") throw new ComplaintError("This complaint isn't waiting for your confirmation.");
  if (action === "confirm") {
    await transaction(async (conn) => {
      await execute("UPDATE complaints SET status = 'closed', closed_at = NOW() WHERE id = ?", [id], conn);
      await addEvent(conn, id, "closed", studentUserId, "Confirmed fixed by the student");
    });
    return;
  }
  if (!reason) throw new ComplaintError("Tell the warden what is still wrong.");
  const back: ComplaintStatus = c.technician_id ? "assigned" : "in_review";
  await transaction(async (conn) => {
    await execute("UPDATE complaints SET status = ?, reopen_count = reopen_count + 1, resolved_at = NULL WHERE id = ?", [back, id], conn);
    await addEvent(conn, id, "reopened", studentUserId, reason);
  });
  await notify({
    event: "complaint_update",
    studentId: c.student_id,
    toAdmins: true,
    toWardens: true,
    subject: `Complaint reopened: ${c.title}`,
    text: `${c.ticket_no} · The student says it is not fixed: ${reason}`,
    links: { staff: `/admin/complaints/${c.id}` },
  }).catch(() => {});
}

/** Closes complaints left "done" without an answer from the student for the set number of days. */
export async function autoCloseComplaints() {
  const settings = await getSettings();
  const days = Math.max(1, Number(settings.complaint_autoclose_days) || 3);
  const due = await query<{ id: number }>("SELECT id FROM complaints WHERE status = 'resolved' AND resolved_at < NOW() - INTERVAL ? DAY", [days]);
  for (const d of due) {
    await transaction(async (conn) => {
      await execute("UPDATE complaints SET status = 'closed', closed_at = NOW() WHERE id = ? AND status = 'resolved'", [d.id], conn);
      await addEvent(conn, d.id, "closed", null, `Closed automatically after ${days} days`);
    });
  }
  return due.length;
}

export type ComplaintEvent = {
  id: number;
  status: string;
  note: string | null;
  technician: string | null;
  email_status: "sent" | "not_set_up" | "failed" | null;
  by_name: string | null;
  by_role: string | null;
  created_at: string;
};

/** Photos, timeline and the time each step was reached, for the detail pages. */
export async function complaintExtras(id: number) {
  const [files, events] = await Promise.all([
    query<{ id: number; kind: "report" | "completion"; original_name: string | null }>("SELECT id, kind, original_name FROM complaint_files WHERE complaint_id = ? ORDER BY id", [id]),
    query<ComplaintEvent>(
      `SELECT e.id, e.status, e.note, t.name AS technician, e.email_status, u.name AS by_name, u.role AS by_role, e.created_at
         FROM complaint_events e LEFT JOIN users u ON u.id = e.by_user_id LEFT JOIN technicians t ON t.id = e.technician_id
        WHERE e.complaint_id = ? ORDER BY e.created_at, e.id`,
      [id]
    ),
  ]);
  // Latest time each step happened (a reopened complaint goes through steps again)
  const last = (s: string) => [...events].reverse().find((e) => e.status === s)?.created_at ?? null;
  return {
    reportPhotos: files.filter((f) => f.kind === "report"),
    donePhotos: files.filter((f) => f.kind === "completion"),
    events,
    times: { seen: last("in_review"), assigned: last("assigned"), started: last("in_progress"), resolved: last("resolved"), closed: last("closed") },
  };
}
