import Link from "next/link";
import { AlertTriangle, ChevronRight, Receipt, Scale } from "lucide-react";
import { queryOne } from "@/lib/db";
import { localDate, MEAL_ABBR } from "@/lib/meals";
import type { AllergyRow } from "@/lib/serving";
import { stockLevels, stockStatus } from "@/lib/inventory";
import { kg } from "@/lib/waste";
import { cn } from "@/lib/utils";

/** Three quick tiles: today's waste, low stock, purchases waiting for the admin. */
export async function KitchenSummary({ className }: { className?: string } = {}) {
  const today = localDate();
  const [items, waste, pending] = await Promise.all([
    stockLevels(),
    queryOne<{ w: number; meals: number }>(
      `SELECT COALESCE((SELECT SUM(waste_kg) FROM food_production WHERE prod_date = ?), 0) + COALESCE((SELECT SUM(kg) FROM plate_waste WHERE waste_date = ?), 0) AS w,
              (SELECT COUNT(DISTINCT meal_code) FROM food_production WHERE prod_date = ?) AS meals`,
      [today, today, today]
    ),
    queryOne<{ n: number; nobill: number }>("SELECT COUNT(*) AS n, SUM(no_bill_reason IS NOT NULL) AS nobill FROM purchases WHERE status = 'pending'"),
  ]);
  const low = items.filter((i) => stockStatus(i) !== "ok");
  const tiles = [
    {
      href: "/canteen/waste",
      icon: Scale,
      tone: "from-amber-300 to-orange-500 shadow-amber-500/30",
      edge: "from-amber-300 to-orange-500",
      title: "Food wasted today",
      value: kg(waste?.w),
      sub: `${waste?.meals ?? 0} of 4 meals entered`,
    },
    {
      href: "/canteen/inventory?low=1",
      icon: AlertTriangle,
      tone: low.length ? "from-rose-400 to-pink-600 shadow-rose-500/30" : "from-emerald-400 to-teal-600 shadow-emerald-500/30",
      edge: low.length ? "from-rose-400 to-pink-600" : "from-emerald-400 to-teal-600",
      title: "Low or out of stock",
      value: String(low.length),
      sub: low.length ? low.slice(0, 3).map((i) => i.name).join(", ") + (low.length > 3 ? "…" : "") : "Everything above minimum",
    },
    {
      href: "/canteen/inventory/purchases?f=pending",
      icon: Receipt,
      tone: "from-sky-400 to-blue-600 shadow-sky-500/30",
      edge: "from-sky-400 to-blue-600",
      title: "Purchases to check",
      value: String(pending?.n ?? 0),
      sub: `${Number(pending?.nobill ?? 0)} without a bill`,
    },
  ];
  return (
    <div className={className ?? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3"}>
      {tiles.map(({ href, icon: Icon, tone, edge, title, value, sub }) => (
        <Link key={title} href={href} className="group relative flex items-center gap-4 overflow-clip rounded-[22px] border border-line/80 bg-white p-4 shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)] transition hover:-translate-y-0.5 hover:shadow-pop">
          <span className={cn("absolute inset-y-0 left-0 w-1 bg-gradient-to-b", edge)} aria-hidden />
          <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg", tone)}>
            <Icon className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-muted">{title}</p>
            <p className="num text-2xl font-semibold text-ink-900">{value}</p>
            <p className="truncate text-xs text-muted">{sub}</p>
          </div>
          <ChevronRight className="size-4 text-ink-300 transition group-hover:translate-x-0.5" />
        </Link>
      ))}
    </div>
  );
}

/**
 * Students booked to eat on the day who have allergies on file: name, room, the allergy note and the
 * meals they are booked for (the meal being served or coming next is highlighted). Renders nothing when
 * nobody booked has an allergy. Rows come from bookedAllergies() in the page's data load.
 */
export function KitchenAllergies({ rows, focus, title = "booked today", className }: { rows: AllergyRow[]; focus?: string | null; /** e.g. "booked today", "booked on 1 Dec" */ title?: string; className?: string }) {
  if (!rows.length) return null;
  return (
    <div className={cn("relative overflow-clip rounded-[22px] border border-line/80 bg-white shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)]", className)}>
      <span className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-rose-400 to-pink-600" aria-hidden />
      <div className="flex items-center gap-3 border-b border-line/70 px-4 py-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-rose-400 to-pink-600 text-white shadow-sm shadow-rose-500/30">
          <AlertTriangle className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-body">
            {rows.length} {rows.length === 1 ? "student" : "students"} with allergies
          </p>
          <p className="text-xs text-muted">{title[0].toUpperCase() + title.slice(1)} · check before serving</p>
        </div>
      </div>
      <ul className="max-h-80 divide-y divide-line/70 overflow-y-auto">
        {rows.map((r) => (
          <li key={r.id} className="px-4 py-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="min-w-0 truncate text-sm font-semibold text-body">{r.full_name}</p>
              <p className="shrink-0 text-xs text-muted">{r.room_number ? `Room ${r.room_number}` : "No room"}</p>
            </div>
            <p className="mt-0.5 break-words text-[13px] font-semibold text-rose-700">{r.allergies}</p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {r.meals.map((m) => (
                <span key={m} className={cn("rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide", m === focus ? "bg-ink-900 text-saffron-300" : "bg-canvas text-muted")}>
                  {MEAL_ABBR[m] ?? m}
                </span>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
