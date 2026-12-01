// Small display helpers shared by the Items list and the item page (server components only).
import { localDate } from "@/lib/meals";
import { cn } from "@/lib/utils";

/** Days of kitchen use the daily average is taken over (same as the Stock page). */
export const USE_DAYS = 14;

export const TONE = {
  out: { text: "text-rose-600", bar: "bg-rose-500", label: "Out of stock", chip: "bg-rose-50 text-rose-700 ring-rose-200" },
  low: { text: "text-saffron-700", bar: "bg-saffron-500", label: "Low", chip: "bg-saffron-50 text-saffron-800 ring-saffron-200" },
  ok: { text: "text-ink-900", bar: "bg-emerald-500", label: "OK", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};

export const lastsText = (d: number | null) => (d === null ? "—" : d < 1 ? "under a day" : d >= 60 ? "60+ days" : `${Math.floor(d)} day${Math.floor(d) === 1 ? "" : "s"}`);

/** Whole days from a YYYY-MM-DD date to today. */
export function daysSince(d: string | null) {
  if (!d) return null;
  return Math.round((new Date(`${localDate()}T00:00:00`).getTime() - new Date(`${d.slice(0, 10)}T00:00:00`).getTime()) / 86400000);
}

export function agoText(d: string | null) {
  const n = daysSince(d);
  return n === null ? null : n <= 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`;
}

/** Bar fill: the minimum sits at one third of the bar. */
export function levelPct(stock: number, min: number) {
  const s = Number(stock);
  const m = Number(min);
  return m > 0 ? Math.min(100, (s / (m * 3)) * 100) : s > 0 ? 100 : 0;
}

export function LevelBar({ stock, min, status, className, marker }: { stock: number; min: number; status: keyof typeof TONE; className?: string; marker?: boolean }) {
  const p = levelPct(stock, min);
  return (
    <div className={cn("relative h-2 rounded-full bg-canvas ring-1 ring-inset ring-line/70", className)}>
      <div className={cn("h-full rounded-full", TONE[status].bar)} style={{ width: `${Math.max(status === "out" ? 0 : 4, p)}%` }} />
      {marker && Number(min) > 0 && <span className="absolute -top-1 bottom-[-4px] w-0.5 rounded-full bg-ink-900/40" style={{ left: "33.33%" }} title="Minimum" aria-hidden />}
    </div>
  );
}

/** Colours for category dots and the category mix bar. */
export const CAT_DOT = ["bg-emerald-500", "bg-saffron-400", "bg-sky-500", "bg-violet-500", "bg-rose-400", "bg-teal-500", "bg-amber-600", "bg-indigo-400", "bg-lime-500", "bg-stone-400"];
