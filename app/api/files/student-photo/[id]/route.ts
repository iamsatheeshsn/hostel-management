import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { readUpload } from "@/lib/uploads";

export const dynamic = "force-dynamic";

const MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

/**
 * A student's photo. Visible to the hostel office, wardens, canteen and hostel staff (to identify
 * students), to the student themselves, and to the student's parent. Nobody else.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return new NextResponse("Unauthorised", { status: 401 });
  const id = Number((await params).id);
  const s = await queryOne<{ photo_path: string | null; user_id: number }>("SELECT photo_path, user_id FROM students WHERE id = ?", [id]);
  if (!s?.photo_path) return new NextResponse("Not found", { status: 404 });

  let allowed = ["admin", "warden", "canteen", "staff"].includes(session.role);
  if (!allowed && session.role === "student") allowed = s.user_id === session.uid;
  if (!allowed && session.role === "parent") {
    const link = await queryOne<{ n: number }>(
      "SELECT COUNT(*) AS n FROM student_parents sp JOIN parents p ON p.id = sp.parent_id WHERE sp.student_id = ? AND p.user_id = ?",
      [id, session.uid]
    );
    allowed = Number(link?.n) > 0;
  }
  if (!allowed) return new NextResponse("Forbidden", { status: 403 });

  try {
    const data = await readUpload(s.photo_path);
    const ext = s.photo_path.split(".").pop()?.toLowerCase() ?? "jpg";
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": MIME[ext] ?? "image/jpeg",
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("File missing", { status: 404 });
  }
}
