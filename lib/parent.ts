import { query } from "./db";

export type Child = {
  id: number;
  full_name: string;
  reg_no: string;
  course: string | null;
  year_of_study: number | null;
  status: string;
  out_since: string | null;
  photo_v: number | null;
  room_number: string | null;
  bed_no: number | null;
  block_name: string | null;
  warden_name: string | null;
  warden_mobile: string | null;
  warden_id: number | null;
  warden_photo_v: number | null;
};

export async function myChildren(parentUserId: number) {
  return query<Child>(
    `SELECT s.id, s.full_name, s.reg_no, s.course, s.year_of_study, s.status, s.out_since, IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v,
            r.room_number, bd.bed_no, b.name AS block_name, w.name AS warden_name, w.mobile AS warden_mobile, w.id AS warden_id, IF(w.photo_path IS NULL, NULL, UNIX_TIMESTAMP(w.photo_updated_at)) AS warden_photo_v
       FROM parents p
       JOIN student_parents sp ON sp.parent_id = p.id
       JOIN students s ON s.id = sp.student_id
       LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL
       LEFT JOIN rooms r ON r.id = ra.room_id
       LEFT JOIN beds bd ON bd.id = ra.bed_id
       LEFT JOIN blocks b ON b.id = r.block_id
       LEFT JOIN users w ON w.id = b.warden_user_id
      WHERE p.user_id = ?
      ORDER BY s.status = 'vacated', s.full_name`,
    [parentUserId]
  );
}

/** Picks the child from ?child=, falling back to the first one. Never returns another family's child. */
export function pickChild(children: Child[], requested?: string) {
  return children.find((c) => c.id === Number(requested)) ?? children[0] ?? null;
}
