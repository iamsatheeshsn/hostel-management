import type { PoolConnection } from "mysql2/promise";
import { execute, query, queryOne, transaction } from "./db";
import { audit } from "./audit";

export class DomainError extends Error {}

/** Block gender → student gender that may live there. */
export const GENDER_FOR_BLOCK: Record<string, string | null> = { boys: "male", girls: "female", mixed: null };

export type FreeBed = {
  bed_id: number;
  bed_no: number;
  room_id: number;
  room_number: string;
  room_type: string;
  capacity: number;
  occupied: number;
  block_name: string;
  block_code: string;
  block_gender: string;
  floor_name: string;
};

/** Beds that can take a student right now (room active, bed within capacity, no active allocation). */
export async function freeBeds(studentGender?: string, roomId?: number): Promise<FreeBed[]> {
  const params: (string | number)[] = [];
  let where = "";
  if (studentGender) {
    where += " AND (b.gender = 'mixed' OR (b.gender = 'boys' AND ? = 'male') OR (b.gender = 'girls' AND ? = 'female'))";
    params.push(studentGender, studentGender);
  }
  if (roomId) {
    where += " AND r.id = ?";
    params.push(roomId);
  }
  return query<FreeBed>(
    `SELECT bd.id AS bed_id, bd.bed_no, r.id AS room_id, r.room_number, r.room_type, r.capacity,
            (SELECT COUNT(*) FROM room_allocations ra WHERE ra.room_id = r.id AND ra.end_date IS NULL) AS occupied,
            b.name AS block_name, b.code AS block_code, b.gender AS block_gender, f.name AS floor_name
       FROM beds bd
       JOIN rooms r ON r.id = bd.room_id
       JOIN blocks b ON b.id = r.block_id
       JOIN floors f ON f.id = r.floor_id
      WHERE r.status = 'active' AND b.is_active = 1 AND bd.bed_no <= r.capacity
        AND NOT EXISTS (SELECT 1 FROM room_allocations ra WHERE ra.bed_id = bd.id AND ra.end_date IS NULL)
        ${where}
      ORDER BY b.code, f.level, r.room_number, bd.bed_no`,
    params
  );
}

export type UnallocatedStudent = { id: number; full_name: string; reg_no: string; gender: string; course: string | null };

export async function unallocatedStudents(gender?: string | null): Promise<UnallocatedStudent[]> {
  return query<UnallocatedStudent>(
    `SELECT s.id, s.full_name, s.reg_no, s.gender, s.course
       FROM students s
      WHERE s.status IN ('active','on_leave')
        AND NOT EXISTS (SELECT 1 FROM room_allocations ra WHERE ra.student_id = s.id AND ra.end_date IS NULL)
        ${gender ? "AND s.gender = ?" : ""}
      ORDER BY s.full_name`,
    gender ? [gender] : []
  );
}

/** Allocate (or transfer) a student to a bed. */
export async function allocateBed(studentId: number, bedId: number, startDate: string, byUser: number) {
  return transaction(async (conn) => {
    const student = await queryOne<{ id: number; full_name: string; gender: string; status: string }>(
      "SELECT id, full_name, gender, status FROM students WHERE id = ? FOR UPDATE",
      [studentId],
      conn
    );
    if (!student) throw new DomainError("Student not found.");
    if (!["active", "on_leave"].includes(student.status)) throw new DomainError("Only current residents can be given a room.");

    const bed = await queryOne<{ id: number; bed_no: number; room_id: number; capacity: number; status: string; room_number: string; gender: string }>(
      `SELECT bd.id, bd.bed_no, r.id AS room_id, r.capacity, r.status, r.room_number, b.gender
         FROM beds bd JOIN rooms r ON r.id = bd.room_id JOIN blocks b ON b.id = r.block_id
        WHERE bd.id = ? FOR UPDATE`,
      [bedId],
      conn
    );
    if (!bed) throw new DomainError("Bed not found.");
    if (bed.status !== "active") throw new DomainError(`Room ${bed.room_number} is not available for allocation.`);
    if (bed.bed_no > bed.capacity) throw new DomainError("This bed is outside the room's capacity.");
    const allowed = GENDER_FOR_BLOCK[bed.gender];
    if (allowed && allowed !== student.gender) throw new DomainError(`This block is for ${bed.gender} only.`);

    const occupied = await queryOne<{ n: number }>(
      "SELECT COUNT(*) AS n FROM room_allocations WHERE room_id = ? AND end_date IS NULL AND student_id <> ?",
      [bed.room_id, studentId],
      conn
    );
    if ((occupied?.n ?? 0) >= Math.min(bed.capacity, 3)) throw new DomainError(`Room ${bed.room_number} is already full.`);

    const bedTaken = await queryOne<{ id: number }>("SELECT id FROM room_allocations WHERE bed_id = ? AND end_date IS NULL", [bedId], conn);
    if (bedTaken) throw new DomainError("That bed was just taken. Please pick another.");

    const current = await queryOne<{ id: number; room_number: string; bed_id: number }>(
      `SELECT ra.id, r.room_number, ra.bed_id FROM room_allocations ra JOIN rooms r ON r.id = ra.room_id
        WHERE ra.student_id = ? AND ra.end_date IS NULL`,
      [studentId],
      conn
    );
    if (current?.bed_id === bedId) throw new DomainError("The student is already in this bed.");
    if (current) {
      await execute("UPDATE room_allocations SET end_date = ?, end_reason = ? WHERE id = ?", [startDate, `Transferred to room ${bed.room_number}`, current.id], conn);
    }
    const res = await execute(
      "INSERT INTO room_allocations (student_id, room_id, bed_id, start_date, allocated_by) VALUES (?, ?, ?, ?, ?)",
      [studentId, bed.room_id, bedId, startDate, byUser],
      conn
    );
    await audit(byUser, current ? "transfer" : "allocate", "student", studentId, { from: current?.room_number ?? null, to: bed.room_number, bed: bed.bed_no }, conn);
    return { allocationId: res.insertId, transferred: !!current, room: bed.room_number };
  });
}

/** End a student's current allocation (moved out of the room, still a resident). */
export async function releaseBed(studentId: number, date: string, reason: string, byUser: number, conn?: PoolConnection) {
  const run = async (c: PoolConnection) => {
    const current = await queryOne<{ id: number; room_id: number }>(
      "SELECT id, room_id FROM room_allocations WHERE student_id = ? AND end_date IS NULL FOR UPDATE",
      [studentId],
      c
    );
    if (!current) return false;
    await execute("UPDATE room_allocations SET end_date = ?, end_reason = ? WHERE id = ?", [date, reason || "Released", current.id], c);
    await audit(byUser, "release", "student", studentId, { room_id: current.room_id, reason }, c);
    return true;
  };
  return conn ? run(conn) : transaction(run);
}

/** Student permanently leaves the hostel. */
export async function vacateStudent(studentId: number, date: string, reason: string, byUser: number) {
  return transaction(async (conn) => {
    const s = await queryOne<{ id: number; user_id: number; status: string }>("SELECT id, user_id, status FROM students WHERE id = ? FOR UPDATE", [studentId], conn);
    if (!s) throw new DomainError("Student not found.");
    if (s.status === "vacated") throw new DomainError("This student has already left the hostel.");
    await releaseBed(studentId, date, `Left hostel: ${reason}`, byUser, conn);
    await execute("UPDATE students SET status = 'vacated', left_on = ?, exit_reason = ? WHERE id = ?", [date, reason, studentId], conn);
    await execute("UPDATE users SET status = 'inactive' WHERE id = ?", [s.user_id], conn);
    // Deactivate parent logins that no longer have any child living in the hostel
    await execute(
      `UPDATE users SET status = 'inactive'
        WHERE id IN (SELECT p.user_id FROM parents p
                      WHERE p.id IN (SELECT parent_id FROM student_parents WHERE student_id = ?)
                        AND NOT EXISTS (SELECT 1 FROM student_parents sp JOIN students st ON st.id = sp.student_id
                                         WHERE sp.parent_id = p.id AND st.status <> 'vacated'))`,
      [studentId],
      conn
    );
    await audit(byUser, "vacate", "student", studentId, { date, reason }, conn);
  });
}

/** Ensure bed rows exist for 1..capacity. Rows above capacity are kept for history but unusable. */
export async function syncBeds(roomId: number, capacity: number, conn: PoolConnection) {
  for (let n = 1; n <= capacity; n++) {
    await execute("INSERT IGNORE INTO beds (room_id, bed_no) VALUES (?, ?)", [roomId, n], conn);
  }
}
