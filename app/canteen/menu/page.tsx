import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query } from "@/lib/db";
import { formatTime, getMeals, localDate } from "@/lib/meals";
import { isoWeekday, WEEKDAYS } from "@/lib/waste";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/misc";
import { MEAL_COLORS } from "@/components/meal-stats";
import { MenuForm } from "./menu-form";
import { perms } from "@/lib/rbac";
import { ReadOnly } from "@/components/ui/read-only";

export const metadata: Metadata = { title: "Weekly menu" };

export default async function MenuPage() {
  await requirePage("meals");
  const may = await perms("meals");
  const [meals, rows] = await Promise.all([getMeals(), query<{ weekday: number; meal_code: string; dishes: string }>("SELECT weekday, meal_code, dishes FROM weekly_menu")]);
  const menu = Object.fromEntries(rows.map((r) => [`${r.weekday}_${r.meal_code}`, r.dishes]));
  const todayIdx = isoWeekday(localDate());

  const slots = meals.length * 7;
  let planned = 0;
  for (let d = 1; d <= 7; d++) for (const m of meals) if ((menu[`${d}_${m.code}`] ?? "").trim()) planned++;
  const open = slots - planned;

  return (
    <>
      <PageHeader
        title="Weekly menu"
        description="The dishes for each meal. Students see today's menu, and the waste form starts with these dishes."
        actions={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-body shadow-sm ring-1 ring-line">
              <CalendarDays className="size-3.5 text-brand-600" /> Today is {WEEKDAYS[todayIdx - 1]}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1",
                open ? "bg-saffron-50 text-saffron-800 ring-saffron-200" : "bg-emerald-50 text-emerald-700 ring-emerald-200"
              )}
            >
              <span className={cn("size-2 rounded-full", open ? "bg-saffron-500" : "bg-emerald-500")} />
              {planned} of {slots} meals planned
            </span>
          </>
        }
      />
      <ReadOnly when={!may.edit}>
        <MenuForm
          meals={meals.map((m) => ({ code: m.code, name: m.name, time: `${formatTime(m.start_time)} – ${formatTime(m.end_time)}`, color: MEAL_COLORS[m.code] ?? MEAL_COLORS.lunch }))}
          menu={menu}
          todayIdx={todayIdx}
          editable={may.edit}
        />
      </ReadOnly>
    </>
  );
}
