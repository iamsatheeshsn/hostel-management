// Runs once when each server starts.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Meal windows, dates and alerts follow the hostel's local time even on UTC servers (Vercel).
    // Node re-reads TZ when it is assigned, so this applies to everything after it.
    process.env.TZ = process.env.APP_TIMEZONE || "Asia/Kolkata";
    // Background checks (queued alerts, missed meals, late returns) on a normal server;
    // on Vercel they run after page requests and from Vercel Cron instead.
    const { startJobs } = await import("./lib/jobs");
    startJobs();
  }
}
