import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { apiAllows } from "@/lib/rbac";
import { queryOne } from "@/lib/db";
import { readUpload } from "@/lib/uploads";

export const dynamic = "force-dynamic";

/** Bills are private: only canteen staff and admins can open them. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !(await apiAllows("inventory"))) return new NextResponse("Unauthorised", { status: 401 });
  const bill = await queryOne<{ file_path: string; mime: string; original_name: string }>("SELECT file_path, mime, original_name FROM purchase_bills WHERE id = ?", [Number((await params).id)]);
  if (!bill) return new NextResponse("Not found", { status: 404 });
  try {
    const data = await readUpload(bill.file_path);
    const download = new URL(req.url).searchParams.has("download");
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": bill.mime,
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${bill.original_name.replace(/[^\w.\- ]/g, "_")}"`,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("File missing", { status: 404 });
  }
}
