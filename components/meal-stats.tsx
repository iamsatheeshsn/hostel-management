import { cn, pct } from "@/lib/utils";
import { formatTime } from "@/lib/meals";
import type { MealStat } from "@/lib/serving";
import { MEAL_ICON } from "@/components/student/ui";

/** A colour for each meal of the day, shared by meal cards, headcount and menus. */
export const MEAL_COLORS: Record<string, { tile: string; bar: string; soft: string; text: string; ring: string }> = {
  breakfast: { tile: "from-amber-300 to-orange-500 shadow-amber-500/30", bar: "from-amber-300 to-orange-500", soft: "bg-amber-50", text: "text-amber-700", ring: "ring-amber-200" },
  lunch: { tile: "from-emerald-400 to-teal-600 shadow-emerald-500/30", bar: "from-emerald-400 to-teal-600", soft: "bg-emerald-50", text: "text-emerald-700", ring: "ring-emerald-200" },
  snacks: { tile: "from-rose-400 to-pink-600 shadow-rose-500/30", bar: "from-rose-400 to-pink-600", soft: "bg-rose-50", text: "text-rose-700", ring: "ring-rose-200" },
  dinner: { tile: "from-indigo-400 to-violet-600 shadow-indigo-500/30", bar: "from-indigo-400 to-violet-600", soft: "bg-indigo-50", text: "text-indigo-700", ring: "ring-indigo-200" },
};
const fallback = MEAL_COLORS.lunch;

/** One card per meal: booked vs served, extras and missed. */
export function MealStatCards({ stats, currentCode }: { stats: MealStat[]; currentCode?: string | null }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((m) => {
        const live = m.code === currentCode;
        const p = pct(m.plannedServed, m.booked);
        const c = MEAL_COLORS[m.code] ?? fallback;
        const Icon = MEAL_ICON[m.code];
        return (
          <div
            key={m.code}
            className={cn(
              "relative isolate overflow-clip rounded-[22px] p-5 transition hover:-translate-y-0.5",
              live ? "hero-mesh text-white shadow-[0_20px_40px_-20px] shadow-brand-900/60" : "border border-line/80 bg-white shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)]"
            )}
          >
            {!live && <span className={cn("pointer-events-none absolute -right-8 -top-10 -z-10 size-28 rounded-full opacity-60 blur-2xl", c.soft)} aria-hidden />}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className={cn("grid size-10 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg", c.tile)}>{Icon && <Icon className="size-5" />}</span>
                <div>
                  <p className={cn("font-semibold leading-tight", live ? "text-white" : "text-ink-900")}>{m.name}</p>
                  <p className={cn("text-xs", live ? "text-white/65" : "text-muted")}>
                    {formatTime(m.start_time)} – {formatTime(m.end_time)}
                  </p>
                </div>
              </div>
              {live ? (
                <span className="flex items-center gap-1.5 rounded-full bg-saffron-400 px-2.5 py-1 text-[10px] font-bold uppercase text-ink-900">
                  <span className="size-1.5 animate-pulse rounded-full bg-ink-900" /> Live
                </span>
              ) : m.ended ? (
                <span className={cn("rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ring-1", c.soft, c.text, c.ring)}>Done</span>
              ) : null}
            </div>
            <div className="mt-4 flex items-end gap-2">
              <p className={cn("num text-4xl font-semibold leading-none", live ? "text-saffron-300" : "text-ink-900")}>{m.served}</p>
              <p className={cn("pb-1 text-sm", live ? "text-white/70" : "text-muted")}>served of {m.booked} booked</p>
            </div>
            <div className={cn("mt-3 h-2 overflow-hidden rounded-full", live ? "bg-white/15" : c.soft)}>
              <div className={cn("h-full rounded-full bg-gradient-to-r", live ? "from-saffron-300 to-saffron-500" : c.bar)} style={{ width: `${p}%` }} />
            </div>
            <div className={cn("mt-3 flex gap-2 text-xs font-semibold", live ? "text-white/75" : "text-muted")}>
              <span className={cn("rounded-full px-2 py-0.5", live ? "bg-white/10" : "bg-sky-50 text-sky-700")}>
                <b>{m.extra}</b> extra
              </span>
              {m.repeats > 0 && (
                <span className={cn("rounded-full px-2 py-0.5", live ? "bg-white/10" : "bg-violet-50 text-violet-700")}>
                  <b>{m.repeats}</b> repeat
                </span>
              )}
              <span className={cn("rounded-full px-2 py-0.5", live ? "bg-white/10" : m.missed ? "bg-rose-50 text-rose-700" : "bg-stone-100")}>
                <b>{m.missed}</b> missed
              </span>
              <span className={cn("rounded-full px-2 py-0.5", live ? "bg-white/10" : "bg-emerald-50 text-emerald-700")}>
                <b>{m.veg}</b> veg
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Tomorrow's headcount: how much to cook per meal. */
export function HeadcountTable({ stats, title }: { stats: MealStat[]; title?: string }) {
  return (
    <div className="overflow-hidden rounded-[22px] border border-line/80 bg-white shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)]">
      {title && <p className="border-b border-line/80 bg-gradient-to-r from-brand-50/80 via-white to-saffron-50/50 px-5 py-4 font-semibold text-ink-900">{title}</p>}
      <div className="grid grid-cols-2 divide-x divide-y divide-line sm:grid-cols-4 sm:divide-y-0">
        {stats.map((m) => {
          const c = MEAL_COLORS[m.code] ?? fallback;
          const Icon = MEAL_ICON[m.code];
          return (
            <div key={m.code} className="relative p-5">
              <span className={cn("absolute inset-x-0 top-0 h-1 bg-gradient-to-r", c.bar)} aria-hidden />
              <p className={cn("flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider", c.text)}>
                {Icon && <Icon className="size-4" />}
                {m.name}
              </p>
              <p className="num mt-2 text-4xl font-semibold text-ink-900">{m.booked}</p>
              <p className="mt-1 text-xs text-muted">
                <span className="font-semibold text-emerald-700">{m.veg} veg</span> · <span className="font-semibold text-rose-700">{m.nonVeg} non-veg</span>
              </p>
              <p className="mt-1 text-xs text-muted">{m.notBooked} not eating / not marked</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
