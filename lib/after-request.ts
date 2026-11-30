import { after } from "next/server";
import { tickJobs } from "./jobs";

/** On Vercel, runs the background checks after the page has been sent (at most once a minute). */
export function scheduleJobs() {
  if (!process.env.VERCEL) return;
  after(() => tickJobs().catch((e) => console.error("[jobs]", e)));
}
