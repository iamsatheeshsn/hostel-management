"use server";

import { revalidatePath } from "next/cache";
import { requireAction } from "@/lib/rbac";
import { execute, query, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getMeals, roundInfo } from "@/lib/meals";
import { notify } from "@/lib/notify";
import { getSettings } from "@/lib/settings";
import type { FormState } from "@/lib/utils";

type Entry = { studentId: number; presence: "present" | "absent"; meals: Record<string, boolean> };

/** Save the night round for one room: presence tonight + tomorrow's meal availability. */
export async function saveRoomRoundAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("headcount", "edit");
  const roomId = Number(form.get("room_id"));
  let entries: Entry[];
  try {
    entries = JSON.parse(String(form.get("entries") ?? "[]"));
  } catch {
    return { message: "Could not read the form. Please try again." };
  }
  const info = await roundInfo();
  if (info.locked && session.role !== "admin") {
    return { message: `Headcount closed at ${info.cutoff}. Ask the admin to make late changes.` };
  }
  // FH-08: a change after the cut-off needs a reason, kept in the Activity log
  const lateReason = String(form.get("late_reason") ?? "").trim().slice(0, 200);
  if (info.locked && lateReason.length < 3) {
    return { message: "Give a reason for the late change.", errors: { late_reason: "Say why the headcount is changed after the cut-off." } };
  }

  const occupants = await query<{ id: number; status: string }>(
    `SELECT s.id, s.status FROM room_allocations ra JOIN students s ON s.id = ra.student_id
      WHERE ra.room_id = ? AND ra.end_date IS NULL AND s.status IN ('active','on_leave')`,
    [roomId]
  );
  const allowed = new Map(occupants.map((o) => [o.id, o.status]));
  const meals = (await getMeals()).map((m) => m.code);
  const source = session.role === "admin" ? "admin" : "warden";

  const before = new Map(
    (await query<{ student_id: number; status: string }>("SELECT student_id, status FROM room_presence WHERE round_date = ? AND room_id = ?", [info.night, roomId])).map((r) => [r.student_id, r.status])
  );
  await transaction(async (conn) => {
    for (const e of entries) {
      const status = allowed.get(Number(e.studentId));
      if (!status) continue;
      const presence = e.presence === "absent" ? "absent" : "present";
      await execute(
        `INSERT INTO room_presence (student_id, round_date, room_id, status, marked_by) VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE status = VALUES(status), room_id = VALUES(room_id), marked_by = VALUES(marked_by), marked_at = NOW()`,
        [e.studentId, info.night, roomId, presence, session.uid],
        conn
      );
      for (const code of meals) {
        // Students on leave are never booked for meals
        const available = status === "on_leave" ? 0 : e.meals?.[code] ? 1 : 0;
        await execute(
          `INSERT INTO meal_availability (student_id, meal_date, meal_code, available, source, marked_by) VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE available = VALUES(available), source = VALUES(source), marked_by = VALUES(marked_by)`,
          [e.studentId, info.mealDate, code, available, source, session.uid],
          conn
        );
      }
    }
    await audit(session.uid, info.locked ? "late_headcount" : "headcount", "room", roomId, { night: info.night, students: entries.length, ...(info.locked ? { reason: lateReason } : {}) }, conn);
  });
  // Newly absent students without leave: alert the office (and parents, if switched on)
  const settings = await getSettings();
  for (const e of entries) {
    if (e.presence !== "absent" || before.get(Number(e.studentId)) === "absent" || allowed.get(Number(e.studentId)) !== "active") continue;
    const s = await query<{ full_name: string; room_number: string }>(
      "SELECT s.full_name, r.room_number FROM students s JOIN rooms r ON r.id = ? WHERE s.id = ?",
      [roomId, e.studentId]
    );
    const name = s[0]?.full_name ?? "A student";
    await notify({
      event: "absent_night",
      studentId: Number(e.studentId),
      toAdmins: true,
      toParent: settings.notify_absent_parent === "1",
      subject: `${name} was not in the room at night`,
      text: `During tonight's round, ${name} (room ${s[0]?.room_number ?? "?"}) was not in the room and has no approved leave.`,
      links: { parent: "/parent", staff: "/admin/meals" },
      dedupe: `absent:${e.studentId}:${info.night}`,
    });
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}
