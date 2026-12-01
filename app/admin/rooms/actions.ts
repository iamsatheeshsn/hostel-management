"use server";

import { revalidatePath } from "next/cache";
import { requireAction } from "@/lib/rbac";
import { execute, query, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { syncBeds } from "@/lib/hostel";
import { str, type FormState } from "@/lib/utils";

export async function updateRoomAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("rooms", "edit");
  const id = Number(str(form, "id"));
  const capacity = Number(str(form, "capacity"));
  const status = str(form, "status");
  const roomType = str(form, "room_type");
  const notes = str(form, "notes").slice(0, 255);
  if (![1, 2, 3].includes(capacity)) return { errors: { capacity: "A room can hold 1 to 3 students." } };
  if (!["active", "maintenance", "blocked"].includes(status)) return { errors: { status: "Choose a status." } };
  if (!["ac", "non_ac"].includes(roomType)) return { errors: { room_type: "Choose a room type." } };

  const occupied = await query<{ bed_no: number; full_name: string }>(
    `SELECT bd.bed_no, s.full_name FROM room_allocations ra JOIN beds bd ON bd.id = ra.bed_id JOIN students s ON s.id = ra.student_id
      WHERE ra.room_id = ? AND ra.end_date IS NULL`,
    [id]
  );
  const blocking = occupied.filter((o) => o.bed_no > capacity);
  if (blocking.length) {
    return { errors: { capacity: `Bed ${blocking.map((b) => b.bed_no).join(", ")} is occupied (${blocking.map((b) => b.full_name).join(", ")}). Move them first.` } };
  }
  if (status !== "active" && occupied.length) {
    return { errors: { status: `${occupied.length} student${occupied.length > 1 ? "s live" : " lives"} here. Move them before marking the room ${status}.` } };
  }

  await transaction(async (conn) => {
    await execute("UPDATE rooms SET capacity = ?, status = ?, room_type = ?, notes = ? WHERE id = ?", [capacity, status, roomType, notes || null, id], conn);
    await syncBeds(id, capacity, conn);
    await audit(session.uid, "update", "room", id, { capacity, status, roomType }, conn);
  });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Room updated." };
}
