import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { addDays, getMeals, localDate, MEAL_ABBR } from "@/lib/meals";
import { myChildren, pickChild } from "@/lib/parent";
import { mealDay } from "@/lib/student";
import { formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { PageHeader, StatCard } from "@/components/ui/misc";
import { MEAL_STATE, MealDot } from "@/components/meal-chip";
import { ChildSwitcher } from "../child-switcher";

export const metadata: Metadata = { title: "Meals" };

export default async function ParentMeals({ searchParams }: { searchParams: Promise<{ child?: string }> }) {
  const session = await requireRole("parent");
  const kids = await myChildren(session.uid);
  const child = pickChild(kids, (await searchParams).child);
  if (!child) return null;
  const meals = await getMeals();
  const today = localDate();
  const days = await Promise.all(Array.from({ length: 14 }, (_, i) => addDays(today, -i)).map(async (d) => ({ date: d, meals: await mealDay(child.id, d, meals) })));
  const all = days.flatMap((d) => d.meals);
  return (
    <>
      <PageHeader title="Meals" description={`What ${child.full_name.split(" ")[0]} ate in the last 14 days, recorded when the meal QR is scanned at the canteen.`} />
      <ChildSwitcher children={kids} current={child.id} path="/parent/meals" />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-3">
        <StatCard label="Meals taken" value={all.filter((m) => m.state === "served").length} sub="Last 14 days" />
        <StatCard label="Booked but missed" value={all.filter((m) => m.state === "missed").length} sub="You get a message for each" accent="rose" />
        <StatCard label="Not booked" value={all.filter((m) => m.state === "skipped").length} sub="Away or chose not to eat" accent="saffron" />
      </div>
      <Card className="overflow-x-auto">
        <div className="min-w-[420px]">
          <div className="grid grid-cols-[1fr_repeat(4,3.25rem)] gap-2 border-b border-line bg-canvas/60 px-5 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-muted">
            <span className="text-left">Day</span>
            {meals.map((m) => (
              <span key={m.code}>{MEAL_ABBR[m.code]}</span>
            ))}
          </div>
          {days.map((d) => (
            <div key={d.date} className="grid grid-cols-[1fr_repeat(4,3.25rem)] items-center gap-2 border-b border-line px-5 py-2.5 last:border-0">
              <span className="text-sm font-semibold text-body">{d.date === today ? "Today" : formatDate(d.date, { weekday: "short", day: "numeric", month: "short" })}</span>
              {d.meals.map((m) => (
                <span key={m.code} className="flex justify-center">
                  <MealDot state={m.state} title={`${m.name}: ${MEAL_STATE[m.state].label}`} />
                </span>
              ))}
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
