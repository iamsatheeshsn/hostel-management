import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { apiAllows } from "@/lib/rbac";
import { buildTemplate } from "@/lib/student-import";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session || !(await apiAllows("students", "add"))) return new NextResponse("Unauthorised", { status: 401 });
  const buf = await buildTemplate();
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="students-import-template.xlsx"',
    },
  });
}
