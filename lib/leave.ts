import type { PoolConnection } from "mysql2/promise";
import { execute, query, queryOne, transaction } from "./db";
import { audit } from "./audit";
import { addDays, getMeals, localDate } from "./meals";
import { DomainError } from "./hostel";
import { notify } from "./notify";
import { getSettings } from "./settings";
import { formatDate } from "./utils";
import { masterLabels } from "./masters";


export const fmtDT = (d: string) => formatDate(d, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const toSql = (d: Date) => `${localDate(d)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:00`;
export const nowSql = () => toSql(new Date());

async function studentName(id: number, conn?: PoolConnection) {
  return (await queryOne<{ full_name: string }>("SELECT full_name FROM students WHERE id = ?", [id], conn))?.full_name ?? "Your ward";
}

/** Marks every meal that starts inside the leave window as "not eating" (unless already served). */
export async function excludeMeals(studentId: number, fromAt: string, toAt: string, byUser: number | null, conn: PoolConnection) {
  const meals = await getMeals();
  let d = fromAt.slice(0, 10);
  const last = toAt.slice(0, 10);
  while (d <= last) {
    for (const m of meals) {
      const start = `${d} ${m.start_time}:00`;
      if (start >= fromAt && start < toAt) {
        await execute(
          `INSERT INTO meal_availability (student_id, meal_date, meal_code, available, source, marked_by)
           SELECT ?, ?, ?, 0, 'system', ? FROM DUAL
            WHERE NOT EXISTS (SELECT 1 FROM meal_servings WHERE student_id = ? AND meal_date = ? AND meal_code = ?)
           ON DUPLICATE KEY UPDATE available = 0, source = 'system', marked_by = VALUES(marked_by)`,
          [studentId, d, m.code, byUser, studentId, d, m.code],
          conn
        );
      }
    }
    d = addDays(d, 1);
  }
}

/** After an early return, meals still ahead in the leave window are booked again. */
async function restoreMeals(studentId: number, returnAt: string, toAt: string, conn: PoolConnection) {
  const meals = await getMeals();
  let d = returnAt.slice(0, 10);
  while (d <= toAt.slice(0, 10)) {
    for (const m of meals) {
      const start = `${d} ${m.start_time}:00`;
      if (start > returnAt && start < toAt) {
        await execute("UPDATE meal_availability SET available = 1 WHERE student_id = ? AND meal_date = ? AND meal_code = ? AND source = 'system'", [studentId, d, m.code], conn);
      }
    }
    d = addDays(d, 1);
  }
}

export async function submitLeave(studentId: number, userId: number, v: { type: string; fromAt: string; toAt: string; reason: string; destination: string; contact: string }) {
  // ST-04 leave rules from Admin > Settings
  const rules = await getSettings();
  const ms = (d: string) => new Date(d.replace(" ", "T")).getTime();
  const maxDays = Number(rules.leave_max_days) || 0;
  const notice = Number(rules.leave_min_notice_hours) || 0;
  if (maxDays && ms(v.toAt) - ms(v.fromAt) > maxDays * 86_400_000) {
    throw new DomainError(`Leave can be at most ${maxDays} day${maxDays === 1 ? "" : "s"}. For longer leave, speak to the hostel office.`);
  }
  if (notice && ms(v.fromAt) - Date.now() < notice * 3_600_000) {
    throw new DomainError(`Ask at least ${notice} hour${notice === 1 ? "" : "s"} before you leave. For an urgent leave, speak to the warden.`);
  }
  const overlap = await queryOne<{ id: number }>(
    "SELECT id FROM leave_requests WHERE student_id = ? AND status IN ('pending','approved') AND from_at < ? AND COALESCE(ext_to_at, to_at) > ?",
    [studentId, v.toAt, v.fromAt]
  );
  if (overlap) throw new DomainError("You already have a leave request for these dates.");
  const r = await execute(
    "INSERT INTO leave_requests (student_id, leave_type, from_at, to_at, reason, destination, contact_phone) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [studentId, v.type, v.fromAt, v.toAt, v.reason, v.destination || null, v.contact || null]
  );
  await audit(userId, "create", "leave", r.insertId, { from: v.fromAt, to: v.toAt });
  const name = await studentName(studentId);
  const settings = await getSettings();
  const typeLabel = (await masterLabels("leave_type"))[v.type] ?? v.type;
  await notify({
    event: "leave_submitted",
    studentId,
    toParent: settings.notify_leave !== "0",
    toAdmins: true,
    subject: `${name} has requested leave`,
    text: `${name} has asked for leave (${typeLabel}) from ${fmtDT(v.fromAt)} to ${fmtDT(v.toAt)}.\nReason: ${v.reason}${v.destination ? `\nGoing to: ${v.destination}` : ""}\n\nThe hostel office will approve or reject it. You can see it in the parent app.`,
    links: { parent: "/parent/leave", staff: "/admin/leave" },
    dedupe: `leave_submitted:${r.insertId}`,
  });
  return r.insertId;
}

export async function decideLeave(leaveId: number, approve: boolean, note: string, byUser: number) {
  const leave = await transaction(async (conn) => {
    const l = await queryOne<{ id: number; student_id: number; status: string; from_at: string; to_at: string }>(
      "SELECT id, student_id, status, from_at, to_at FROM leave_requests WHERE id = ? FOR UPDATE",
      [leaveId],
      conn
    );
    if (!l) throw new DomainError("Leave request not found.");
    if (l.status !== "pending") throw new DomainError("This request has already been decided.");
    // ST-04: when switched on, a parent who has the Parent App must confirm before approval
    if (approve && (await getSettings()).leave_parent_ack_required === "1") {
      const ack = await queryOne<{ ack: string | null; has_parent: number }>(
        `SELECT parent_ack_at AS ack, EXISTS (SELECT 1 FROM student_parents sp JOIN parents p ON p.id = sp.parent_id WHERE sp.student_id = ? AND p.user_id IS NOT NULL) AS has_parent
           FROM leave_requests WHERE id = ?`,
        [l.student_id, leaveId],
        conn
      );
      if (!ack?.ack && Number(ack?.has_parent) === 1) throw new DomainError("Waiting for the parent to confirm this leave in the Parent App. It can be approved once they tap “I’m aware” (or switch the rule off in Settings).");
    }
    await execute("UPDATE leave_requests SET status = ?, decided_by = ?, decided_at = NOW(), decision_note = ? WHERE id = ?", [approve ? "approved" : "rejected", byUser, note || null, leaveId], conn);
    if (approve) await excludeMeals(l.student_id, l.from_at, l.to_at, byUser, conn);
    await audit(byUser, approve ? "approve" : "reject", "leave", leaveId, { note }, conn);
    return l;
  });
  const name = await studentName(leave.student_id);
  const settings = await getSettings();
  await notify({
    event: approve ? "leave_approved" : "leave_rejected",
    studentId: leave.student_id,
    toParent: settings.notify_leave !== "0",
    toStudent: true,
    subject: approve ? `Leave approved for ${name}` : `Leave not approved for ${name}`,
    text: approve
      ? `The hostel has approved ${name}'s leave from ${fmtDT(leave.from_at)} to ${fmtDT(leave.to_at)}.${note ? `\nNote: ${note}` : ""}\nMeals during this time have been cancelled. You'll get a message when ${name.split(" ")[0]} leaves and returns.`
      : `The hostel has not approved ${name}'s leave from ${fmtDT(leave.from_at)} to ${fmtDT(leave.to_at)}.${note ? `\nReason: ${note}` : ""}`,
    forStudent: approve
      ? {
          subject: "Your leave is approved",
          text: `You may leave from ${fmtDT(leave.from_at)} and must be back by ${fmtDT(leave.to_at)}.${note ? `\nNote: ${note}` : ""}\nYour meals during this time have been cancelled. Sign out at the gate when you leave.`,
        }
      : {
          subject: "Your leave was not approved",
          text: `The hostel has not approved your leave from ${fmtDT(leave.from_at)} to ${fmtDT(leave.to_at)}.${note ? `\nReason: ${note}` : ""}`,
        },
    links: { parent: "/parent/leave", student: "/student/leave" },
    dedupe: `leave_decided:${leaveId}`,
  });
}

export async function cancelLeave(leaveId: number, studentId: number, userId: number) {
  const r = await execute("UPDATE leave_requests SET status = 'cancelled' WHERE id = ? AND student_id = ? AND status = 'pending'", [leaveId, studentId]);
  if (!r.affectedRows) throw new DomainError("Only pending requests can be cancelled.");
  await audit(userId, "cancel", "leave", leaveId);
  const name = await studentName(studentId);
  await notify({ event: "leave_cancelled", studentId, toParent: true, subject: `${name} cancelled a leave request`, text: `${name} has cancelled their pending leave request.`, links: { parent: "/parent/leave" }, dedupe: `leave_cancelled:${leaveId}` });
}

export async function requestExtension(leaveId: number, studentId: number, newTo: string, reason: string, userId: number) {
  const l = await queryOne<{ to_at: string; status: string; ext_status: string | null }>("SELECT to_at, status, ext_status FROM leave_requests WHERE id = ? AND student_id = ?", [leaveId, studentId]);
  if (!l || l.status !== "approved") throw new DomainError("Only approved leave can be extended.");
  if (l.ext_status === "pending") throw new DomainError("An extension request is already waiting.");
  if (newTo <= l.to_at) throw new DomainError("The new return time must be after the current one.");
  await execute("UPDATE leave_requests SET ext_to_at = ?, ext_reason = ?, ext_status = 'pending' WHERE id = ?", [newTo, reason, leaveId]);
  await audit(userId, "request_extension", "leave", leaveId, { newTo });
  const name = await studentName(studentId);
  await notify({
    event: "extension_requested",
    studentId,
    toParent: true,
    toAdmins: true,
    subject: `${name} asked to extend leave`,
    text: `${name} has asked to return on ${fmtDT(newTo)} instead of ${fmtDT(l.to_at)}.\nReason: ${reason}`,
    links: { parent: "/parent/leave", staff: "/admin/leave" },
    dedupe: `ext_req:${leaveId}:${newTo}`,
  });
}

export async function decideExtension(leaveId: number, approve: boolean, byUser: number) {
  const l = await transaction(async (conn) => {
    const l = await queryOne<{ student_id: number; to_at: string; ext_to_at: string; ext_status: string }>(
      "SELECT student_id, to_at, ext_to_at, ext_status FROM leave_requests WHERE id = ? FOR UPDATE",
      [leaveId],
      conn
    );
    if (!l || l.ext_status !== "pending") throw new DomainError("No extension is waiting for a decision.");
    if (approve) {
      await execute("UPDATE leave_requests SET to_at = ext_to_at, ext_status = 'approved' WHERE id = ?", [leaveId], conn);
      await excludeMeals(l.student_id, l.to_at, l.ext_to_at, byUser, conn);
    } else {
      await execute("UPDATE leave_requests SET ext_status = 'rejected' WHERE id = ?", [leaveId], conn);
    }
    await audit(byUser, approve ? "approve_extension" : "reject_extension", "leave", leaveId, undefined, conn);
    return l;
  });
  const name = await studentName(l.student_id);
  await notify({
    event: approve ? "extension_approved" : "extension_rejected",
    studentId: l.student_id,
    toParent: true,
    toStudent: true,
    subject: approve ? `Leave extended for ${name}` : `Leave extension not approved for ${name}`,
    text: approve ? `${name} may now return by ${fmtDT(l.ext_to_at)}.` : `${name} should return by ${fmtDT(l.to_at)} as originally approved.`,
    forStudent: approve
      ? { subject: "Your leave is extended", text: `You may now return by ${fmtDT(l.ext_to_at)}.` }
      : { subject: "Your extension was not approved", text: `Please return by ${fmtDT(l.to_at)} as originally approved.` },
    links: { parent: "/parent/leave", student: "/student/leave" },
    dedupe: `ext_dec:${leaveId}:${l.ext_to_at}`,
  });
}

export async function checkOut(studentId: number, leaveId: number | null, note: string, byUser: number) {
  const at = nowSql();
  await transaction(async (conn) => {
    const s = await queryOne<{ status: string; out_since: string | null }>("SELECT status, out_since FROM students WHERE id = ? FOR UPDATE", [studentId], conn);
    if (!s || !["active", "on_leave"].includes(s.status)) throw new DomainError("Only current residents can be checked out.");
    if (s.out_since) throw new DomainError("This student is already marked as out.");
    if (leaveId) {
      const l = await queryOne<{ status: string }>("SELECT status FROM leave_requests WHERE id = ? AND student_id = ?", [leaveId, studentId], conn);
      if (l?.status !== "approved") throw new DomainError("This leave is not approved.");
    } else if (note.length < 3) {
      throw new DomainError("Give a reason for leaving without approved leave.");
    }
    await execute("INSERT INTO movements (student_id, leave_id, direction, moved_at, note, marked_by) VALUES (?, ?, 'out', ?, ?, ?)", [studentId, leaveId, at, note || null, byUser], conn);
    await execute("UPDATE students SET out_since = ?, status = 'on_leave' WHERE id = ?", [at, studentId], conn);
    await audit(byUser, "check_out", "student", studentId, { leaveId, note }, conn);
  });
  const name = await studentName(studentId);
  const settings = await getSettings();
  await notify({
    event: "checked_out",
    studentId,
    toParent: settings.notify_movement !== "0",
    toAdmins: !leaveId,
    subject: `${name} left the hostel`,
    text: `${name} left the hostel at ${fmtDT(at)}${leaveId ? " on approved leave" : `. Note from the hostel: ${note}`}.`,
    links: { parent: "/parent", staff: "/admin/leave?tab=out" },
    dedupe: `out:${studentId}:${at}`,
  });
}

export async function checkIn(studentId: number, note: string, byUser: number) {
  const at = nowSql();
  await transaction(async (conn) => {
    const s = await queryOne<{ out_since: string | null }>("SELECT out_since FROM students WHERE id = ? FOR UPDATE", [studentId], conn);
    if (!s?.out_since) throw new DomainError("This student is not marked as out.");
    const lastOut = await queryOne<{ leave_id: number | null }>("SELECT leave_id FROM movements WHERE student_id = ? AND direction = 'out' ORDER BY moved_at DESC, id DESC LIMIT 1", [studentId], conn);
    await execute("INSERT INTO movements (student_id, leave_id, direction, moved_at, note, marked_by) VALUES (?, ?, 'in', ?, ?, ?)", [studentId, lastOut?.leave_id ?? null, at, note || null, byUser], conn);
    await execute("UPDATE students SET out_since = NULL, status = 'active' WHERE id = ?", [studentId], conn);
    if (lastOut?.leave_id) {
      const l = await queryOne<{ to_at: string }>("SELECT to_at FROM leave_requests WHERE id = ?", [lastOut.leave_id], conn);
      await execute("UPDATE leave_requests SET status = 'completed' WHERE id = ? AND status = 'approved'", [lastOut.leave_id], conn);
      if (l && l.to_at > at) await restoreMeals(studentId, at, l.to_at, conn);
    }
    await audit(byUser, "check_in", "student", studentId, { note }, conn);
  });
  const name = await studentName(studentId);
  const settings = await getSettings();
  await notify({
    event: "checked_in",
    studentId,
    toParent: settings.notify_movement !== "0",
    subject: `${name} is back at the hostel`,
    text: `${name} returned to the hostel at ${fmtDT(at)}.`,
    links: { parent: "/parent" },
    dedupe: `in:${studentId}:${at}`,
  });
}

/** Leaves that should be checked out today or earlier but haven't been. */
export async function dueOut(blockIds?: number[]) {
  return query<LeaveRow>(
    `${LEAVE_SELECT} WHERE l.status = 'approved' AND s.out_since IS NULL AND DATE(l.from_at) <= CURDATE()
       AND NOT EXISTS (SELECT 1 FROM movements m WHERE m.leave_id = l.id AND m.direction = 'out')
       ${blockIds ? `AND b.id IN (${blockIds.map(() => "?").join(",") || "NULL"})` : ""}
     ORDER BY l.from_at`,
    blockIds ?? []
  );
}

export type OutRow = { student_id: number; full_name: string; reg_no: string; room_number: string | null; out_since: string; leave_id: number | null; to_at: string | null; reason: string | null; note: string | null; overdue: number };

export async function outNow(blockIds?: number[]) {
  const settings = await getSettings();
  const grace = Number(settings.leave_grace_minutes) || 60;
  return query<OutRow>(
    `SELECT s.id AS student_id, s.full_name, s.reg_no, r.room_number, s.out_since, m.leave_id, l.to_at, l.reason, m.note,
            (l.to_at IS NOT NULL AND l.to_at + INTERVAL ? MINUTE < NOW()) AS overdue
       FROM students s
       JOIN movements m ON m.id = (SELECT id FROM movements WHERE student_id = s.id AND direction = 'out' ORDER BY moved_at DESC, id DESC LIMIT 1)
       LEFT JOIN leave_requests l ON l.id = m.leave_id
       LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL
       LEFT JOIN rooms r ON r.id = ra.room_id LEFT JOIN blocks b ON b.id = r.block_id
      WHERE s.out_since IS NOT NULL ${blockIds ? `AND b.id IN (${blockIds.map(() => "?").join(",") || "NULL"})` : ""}
      ORDER BY overdue DESC, l.to_at`,
    [grace, ...(blockIds ?? [])]
  );
}

export type LeaveRow = {
  id: number;
  student_id: number;
  full_name: string;
  reg_no: string;
  room_number: string | null;
  leave_type: string;
  leave_type_label: string;
  from_at: string;
  to_at: string;
  reason: string;
  destination: string | null;
  contact_phone: string | null;
  status: string;
  parent_ack_at: string | null;
  decision_note: string | null;
  decided_at: string | null;
  decided_by_name: string | null;
  ext_to_at: string | null;
  ext_reason: string | null;
  ext_status: string | null;
  created_at: string;
  out_at: string | null;
  in_at: string | null;
};

export const LEAVE_SELECT = `
  SELECT l.id, l.student_id, s.full_name, s.reg_no, r.room_number, l.leave_type, COALESCE(lt.label, l.leave_type) AS leave_type_label, l.from_at, l.to_at, l.reason, l.destination, l.contact_phone,
         l.status, l.parent_ack_at, l.decision_note, l.decided_at, u.name AS decided_by_name, l.ext_to_at, l.ext_reason, l.ext_status, l.created_at,
         (SELECT MIN(moved_at) FROM movements m WHERE m.leave_id = l.id AND m.direction = 'out') AS out_at,
         (SELECT MAX(moved_at) FROM movements m WHERE m.leave_id = l.id AND m.direction = 'in') AS in_at
    FROM leave_requests l
    JOIN students s ON s.id = l.student_id
    LEFT JOIN master_values lt ON lt.type = 'leave_type' AND lt.code = l.leave_type
    LEFT JOIN users u ON u.id = l.decided_by
    LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL
    LEFT JOIN rooms r ON r.id = ra.room_id
    LEFT JOIN blocks b ON b.id = r.block_id`;
