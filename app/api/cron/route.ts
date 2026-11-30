import { NextResponse } from "next/server";
import { runJobs } from "@/lib/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Runs the background checks (alerts queue, missed meals, late returns, complaint auto-close).
 * Called by Vercel Cron (see vercel.json). When CRON_SECRET is set, Vercel sends it as a bearer
 * token and any other caller is refused.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorised", { status: 401 });
  await runJobs();
  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}
