import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { localDate } from "@/lib/meals";
import { mealStats } from "@/lib/serving";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session || !["canteen", "admin"].includes(session.role)) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const meal = req.nextUrl.searchParams.get("meal");
  const stats = await mealStats(localDate());
  const m = stats.find((s) => s.code === meal);
  return NextResponse.json(m ? { booked: m.booked, served: m.served, plannedServed: m.plannedServed, extra: m.extra, repeats: m.repeats } : null, { headers: { "Cache-Control": "no-store" } });
}
