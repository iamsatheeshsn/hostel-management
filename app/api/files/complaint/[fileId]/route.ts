import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { readUpload } from "@/lib/uploads";
import { canSee, getComplaint } from "@/lib/complaints";

export const dynamic = "force-dynamic";

/** A complaint photo. Visible to admins, the block's warden and the student who raised it. */
export async function GET(_req: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const session = await getSession();
  if (!session) return new NextResponse("Unauthorised", { status: 401 });
  const f = await queryOne<{ complaint_id: number; file_path: string; mime: string }>(
    "SELECT complaint_id, file_path, mime FROM complaint_files WHERE id = ?",
    [Number((await params).fileId)]
  );
  if (!f) return new NextResponse("Not found", { status: 404 });
  const c = await getComplaint(f.complaint_id);
  if (!c || !canSee(session, c)) return new NextResponse("Forbidden", { status: 403 });
  try {
    const data = await readUpload(f.file_path);
    return new NextResponse(new Uint8Array(data), {
      headers: { "Content-Type": f.mime, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new NextResponse("File missing", { status: 404 });
  }
}
