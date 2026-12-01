"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAction } from "@/lib/rbac";
import { execute, isDuplicate, queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { str, type FormState } from "@/lib/utils";

const floorName = (level: number) => (level === 0 ? "Ground Floor" : `Floor ${level}`);

export async function createBlockAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("hostel", "add");
  const name = str(form, "name");
  const code = str(form, "code").toUpperCase();
  const gender = str(form, "gender");
  const floors = Number(str(form, "floors"));
  const warden = Number(str(form, "warden_user_id")) || null;
  const errors: Record<string, string> = {};
  if (name.length < 2) errors.name = "Enter a block name.";
  if (!/^[A-Z0-9]{1,10}$/.test(code)) errors.code = "Use 1–10 letters or numbers, e.g. A or BH1.";
  if (!["boys", "girls", "mixed"].includes(gender)) errors.gender = "Choose who lives in this block.";
  if (!Number.isInteger(floors) || floors < 1 || floors > 20) errors.floors = "Between 1 and 20 floors.";
  if (Object.keys(errors).length) return { errors };

  let blockId: number;
  try {
    blockId = await transaction(async (conn) => {
      const b = await execute("INSERT INTO blocks (name, code, gender, warden_user_id) VALUES (?, ?, ?, ?)", [name, code, gender, warden], conn);
      for (let level = 0; level < floors; level++) {
        await execute("INSERT INTO floors (block_id, level, name) VALUES (?, ?, ?)", [b.insertId, level, floorName(level)], conn);
      }
      await audit(session.uid, "create", "block", b.insertId, { name, code, floors }, conn);
      return b.insertId;
    });
  } catch (err) {
    if (isDuplicate(err, "uq_blocks_code")) return { errors: { code: "Another block already uses this code." } };
    throw err;
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/hostel/${blockId}?created=1`);
}

export async function updateBlockAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("hostel", "edit");
  const id = Number(str(form, "id"));
  const name = str(form, "name");
  const gender = str(form, "gender");
  const description = str(form, "description").slice(0, 255);
  const warden = Number(str(form, "warden_user_id")) || null;
  if (name.length < 2) return { errors: { name: "Enter a block name." } };
  if (!["boys", "girls", "mixed"].includes(gender)) return { errors: { gender: "Choose who lives in this block." } };
  if (gender !== "mixed") {
    const clash = await queryOne<{ n: number }>(
      `SELECT COUNT(*) AS n FROM room_allocations ra JOIN rooms r ON r.id = ra.room_id JOIN students s ON s.id = ra.student_id
        WHERE r.block_id = ? AND ra.end_date IS NULL AND s.gender <> ?`,
      [id, gender === "boys" ? "male" : "female"]
    );
    if (clash?.n) return { errors: { gender: `${clash.n} current resident(s) don't match. Move them first.` } };
  }
  await execute("UPDATE blocks SET name = ?, gender = ?, description = ?, warden_user_id = ? WHERE id = ?", [name, gender, description || null, warden, id]);
  await audit(session.uid, "update", "block", id, { name, gender });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Block saved." };
}

export async function addFloorAction(form: FormData) {
  const session = await requireAction("hostel", "add");
  const blockId = Number(str(form, "block_id"));
  const next = await queryOne<{ level: number }>("SELECT COALESCE(MAX(level) + 1, 0) AS level FROM floors WHERE block_id = ?", [blockId]);
  const level = next?.level ?? 0;
  await execute("INSERT INTO floors (block_id, level, name) VALUES (?, ?, ?)", [blockId, level, floorName(level)]);
  await audit(session.uid, "create", "floor", blockId, { level });
  revalidatePath(`/admin/hostel/${blockId}`);
}

export async function addRoomsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("hostel", "add");
  const blockId = Number(str(form, "block_id"));
  const floorId = Number(str(form, "floor_id"));
  const prefix = str(form, "prefix").toUpperCase();
  const start = Number(str(form, "start"));
  const count = Number(str(form, "count"));
  const capacity = Number(str(form, "capacity"));
  const roomType = str(form, "room_type");
  const errors: Record<string, string> = {};
  if (!floorId) errors.floor_id = "Choose a floor.";
  if (!/^[A-Z0-9-]{0,10}$/.test(prefix)) errors.prefix = "Letters, numbers or '-' only.";
  if (!Number.isInteger(start) || start < 0 || start > 999) errors.start = "0–999";
  if (!Number.isInteger(count) || count < 1 || count > 50) errors.count = "1–50 rooms at a time.";
  if (![1, 2, 3].includes(capacity)) errors.capacity = "1 to 3 beds.";
  if (!["ac", "non_ac"].includes(roomType)) errors.room_type = "Choose a type.";
  if (Object.keys(errors).length) return { errors };

  const floor = await queryOne<{ id: number }>("SELECT id FROM floors WHERE id = ? AND block_id = ?", [floorId, blockId]);
  if (!floor) return { errors: { floor_id: "Choose a floor in this block." } };

  const { created, skipped } = await transaction(async (conn) => {
    let created = 0;
    const skipped: string[] = [];
    for (let i = 0; i < count; i++) {
      const number = `${prefix}${String(start + i).padStart(2, "0")}`;
      const exists = await queryOne<{ id: number }>("SELECT id FROM rooms WHERE block_id = ? AND room_number = ?", [blockId, number], conn);
      if (exists) {
        skipped.push(number);
        continue;
      }
      const r = await execute(
        "INSERT INTO rooms (block_id, floor_id, room_number, room_type, capacity) VALUES (?, ?, ?, ?, ?)",
        [blockId, floorId, number, roomType, capacity],
        conn
      );
      for (let bed = 1; bed <= capacity; bed++) await execute("INSERT INTO beds (room_id, bed_no) VALUES (?, ?)", [r.insertId, bed], conn);
      created++;
    }
    await audit(session.uid, "create", "rooms", blockId, { floorId, created, skipped }, conn);
    return { created, skipped };
  });
  revalidatePath("/admin", "layout");
  if (!created) return { message: `No rooms added. ${skipped.join(", ")} already exist.` };
  return { ok: true, message: `${created} room${created > 1 ? "s" : ""} added${skipped.length ? `; skipped existing ${skipped.join(", ")}` : ""}.` };
}
