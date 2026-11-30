import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { readUpload } from "@/lib/uploads";

export const dynamic = "force-dynamic";

const MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const STAFF = ["admin", "warden", "canteen", "staff", "asset"];

/**
 * An account's photo.
 * - Staff photos (admin, warden, canteen, hostel staff, asset manager): any signed-in user, so students
 *   and parents can recognise the warden.
 * - Parent photos: the parent, the hostel office, wardens, hostel staff, and the parent's own children.
 * - Student accounts: sent on to the student photo, which has its own rules.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return new NextResponse("Unauthorised", { status: 401 });
  const id = Number((await params).id);
  const u = await queryOne<{ role: string; photo_path: string | null }>("SELECT role, photo_path FROM users WHERE id = ?", [id]);
  if (!u) return new NextResponse("Not found", { status: 404 });

  if (u.role === "student") {
    const s = await queryOne<{ id: number }>("SELECT id FROM students WHERE user_id = ?", [id]);
    if (!s) return new NextResponse("Not found", { status: 404 });
    const url = new URL(`/api/files/student-photo/${s.id}`, req.url);
    url.search = new URL(req.url).search;
    return NextResponse.redirect(url);
  }
  let allowed = session.uid === id || STAFF.includes(u.role);
  if (!allowed && u.role === "parent") {
    allowed = ["admin", "warden", "staff"].includes(session.role);
    if (!allowed && session.role === "student") {
      const link = await queryOne<{ n: number }>(
        "SELECT COUNT(*) AS n FROM parents p JOIN student_parents sp ON sp.parent_id = p.id JOIN students s ON s.id = sp.student_id WHERE p.user_id = ? AND s.user_id = ?",
        [id, session.uid]
      );
      allowed = Number(link?.n) > 0;
    }
  }
  if (!allowed) return new NextResponse("Forbidden", { status: 403 });
  if (!u.photo_path) return new NextResponse("Not found", { status: 404 });

  try {
    const data = await readUpload(u.photo_path);
    const ext = u.photo_path.split(".").pop()?.toLowerCase() ?? "jpg";
    return new NextResponse(new Uint8Array(data), {
      headers: { "Content-Type": MIME[ext] ?? "image/jpeg", "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new NextResponse("File missing", { status: 404 });
  }
}
