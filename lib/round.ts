import { query, queryOne } from "./db";
import type { MealCode } from "./meals";

export type RoundRoom = {
  id: number;
  room_number: string;
  block_id: number;
  block_code: string;
  block_name: string;
  floor_id: number;
  floor_name: string;
  floor_level: number;
  occupants: number;
  marked: number;
  absent: number;
  /** Marked present tonight */
  present: number;
  /** Checked out at the gate (on leave or out) */
  outside: number;
};

/** Blocks a warden looks after; all blocks if none are assigned to them (or for admins). */
export async function roundBlockIds(userId: number, role: string): Promise<number[]> {
  if (role === "warden") {
    const own = await query<{ id: number }>("SELECT id FROM blocks WHERE is_active = 1 AND warden_user_id = ?", [userId]);
    if (own.length) return own.map((b) => b.id);
  }
  return (await query<{ id: number }>("SELECT id FROM blocks WHERE is_active = 1")).map((b) => b.id);
}

export async function roundRooms(blockIds: number[], night: string): Promise<RoundRoom[]> {
  if (!blockIds.length) return [];
  return query<RoundRoom>(
    `SELECT r.id, r.room_number, b.id AS block_id, b.code AS block_code, b.name AS block_name,
            f.id AS floor_id, f.name AS floor_name, f.level AS floor_level,
            COUNT(ra.id) AS occupants,
            COUNT(rp.student_id) AS marked,
            SUM(rp.status = 'absent') AS absent,
            SUM(rp.status = 'present') AS present,
            SUM(s.out_since IS NOT NULL) AS outside
       FROM rooms r
       JOIN blocks b ON b.id = r.block_id
       JOIN floors f ON f.id = r.floor_id
       JOIN room_allocations ra ON ra.room_id = r.id AND ra.end_date IS NULL
       JOIN students s ON s.id = ra.student_id AND s.status IN ('active','on_leave')
       LEFT JOIN room_presence rp ON rp.student_id = ra.student_id AND rp.round_date = ?
      WHERE r.block_id IN (${blockIds.map(() => "?").join(",")})
      GROUP BY r.id
      ORDER BY b.code, f.level, r.room_number`,
    [night, ...blockIds]
  );
}

export type RoundStudent = {
  id: number;
  full_name: string;
  reg_no: string;
  status: string;
  food_preference: string;
  bed_no: number;
  presence: "present" | "absent" | null;
  marked_at: string | null;
  avail: Partial<Record<MealCode, { available: number; source: string }>>;
};

export async function roomRoundData(roomId: number, night: string, mealDate: string) {
  const room = await queryOne<{ id: number; room_number: string; block_id: number; block_name: string; block_code: string; floor_name: string }>(
    `SELECT r.id, r.room_number, b.id AS block_id, b.name AS block_name, b.code AS block_code, f.name AS floor_name
       FROM rooms r JOIN blocks b ON b.id = r.block_id JOIN floors f ON f.id = r.floor_id WHERE r.id = ?`,
    [roomId]
  );
  if (!room) return null;
  const students = await query<Omit<RoundStudent, "avail">>(
    `SELECT s.id, s.full_name, s.reg_no, s.status, s.food_preference, bd.bed_no, rp.status AS presence, rp.marked_at
       FROM room_allocations ra
       JOIN students s ON s.id = ra.student_id
       JOIN beds bd ON bd.id = ra.bed_id
       LEFT JOIN room_presence rp ON rp.student_id = s.id AND rp.round_date = ?
      WHERE ra.room_id = ? AND ra.end_date IS NULL AND s.status IN ('active','on_leave')
      ORDER BY bd.bed_no`,
    [night, roomId]
  );
  const avail = students.length
    ? await query<{ student_id: number; meal_code: MealCode; available: number; source: string }>(
        `SELECT student_id, meal_code, available, source FROM meal_availability
          WHERE meal_date = ? AND student_id IN (${students.map(() => "?").join(",")})`,
        [mealDate, ...students.map((s) => s.id)]
      )
    : [];
  return {
    room,
    students: students.map((s) => ({
      ...s,
      avail: Object.fromEntries(avail.filter((a) => a.student_id === s.id).map((a) => [a.meal_code, { available: a.available, source: a.source }])),
    })) as RoundStudent[],
  };
}
