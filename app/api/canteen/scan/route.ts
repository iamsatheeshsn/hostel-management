import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { apiAllows } from "@/lib/rbac";
import { serve } from "@/lib/serving";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || !(await apiAllows("scanner"))) return NextResponse.json({ status: "rejected", message: "Please sign in again." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { token?: string; studentId?: number; meal?: string; extra?: boolean; extraReason?: string };
  const result = await serve({
    token: typeof body.token === "string" ? body.token.slice(0, 200) : undefined,
    studentId: body.token ? undefined : Number(body.studentId) || undefined,
    mealCode: body.meal || null,
    extra: !!body.extra,
    extraReason: typeof body.extraReason === "string" ? body.extraReason.slice(0, 20) : null,
    staffId: session.uid,
  });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
