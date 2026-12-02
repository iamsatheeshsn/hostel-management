import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { apiAllows } from "@/lib/rbac";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session || !(await apiAllows("scanner"))) return NextResponse.json([], { status: 401 });
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 2) return NextResponse.json([]);
  const like = `%${q}%`;
  const rows = await query(
    `SELECT s.id, s.full_name, s.reg_no, s.food_preference, NULLIF(TRIM(s.allergies), '') AS allergies, r.room_number, b.code AS block_code,
            IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v
       FROM students s
       LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL
       LEFT JOIN rooms r ON r.id = ra.room_id LEFT JOIN blocks b ON b.id = r.block_id
      WHERE s.status IN ('active','on_leave') AND (s.full_name LIKE ? OR s.reg_no LIKE ? OR r.room_number LIKE ?)
      ORDER BY s.full_name LIMIT 8`,
    [like, like, like]
  );
  return NextResponse.json(rows);
}
