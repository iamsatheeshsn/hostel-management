import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, MoonStar, UserX } from "lucide-react";
import { query } from "@/lib/db";
import { addDays, currentMeal, getMeals, localDate, mealEnded, roundInfo } from "@/lib/meals";
import { mealStats } from "@/lib/serving";
import { cn, formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { Avatar, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { HeadcountTable, MealStatCards } from "@/components/meal-stats";
import { buttonClass, LinkButton } from "@/components/ui/button";
import { paginateArray } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { requirePage } from "@/lib/rbac";

export const metadata: Metadata = { title: "Meals" };

export default async function MealsReport({ searchParams }: { searchParams: Promise<{ date?: string; meal?: string; missed?: string; extras?: string; absent?: string }> }) {
  await requirePage("meals");
  const sp = await searchParams;
  const today = localDate();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today;
  const meals = await getMeals();
  const meal = meals.find((m) => m.code === sp.meal) ?? meals.find((m) => mealEnded(m, date)) ?? meals[0];
  const info = await roundInfo();
  const ended = mealEnded(meal, date);

  const [stats, tomorrowStats, missed, extras, absent] = await Promise.all([
    mealStats(date),
    date === today ? mealStats(info.mealDate) : Promise.resolve(null),
    ended
      ? query<{ id: number; full_name: string; reg_no: string; room_number: string | null; parent_whatsapp: string | null }>(
          `SELECT s.id, s.full_name, s.reg_no, r.room_number, p.whatsapp AS parent_whatsapp
             FROM meal_availability ma JOIN students s ON s.id = ma.student_id
             LEFT JOIN meal_servings ms ON ms.student_id = ma.student_id AND ms.meal_date = ma.meal_date AND ms.meal_code = ma.meal_code
             LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL LEFT JOIN rooms r ON r.id = ra.room_id
             LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1 LEFT JOIN parents p ON p.id = sp.parent_id
            WHERE ma.meal_date = ? AND ma.meal_code = ? AND ma.available = 1 AND ms.id IS NULL ORDER BY s.full_name`,
          [date, meal.code]
        )
      : Promise.resolve([]),
    query<{ id: number; full_name: string; reg_no: string; method: string; planned: number; serving_no: number; served_at: string; staff: string | null }>(
      `SELECT s.id, s.full_name, s.reg_no, ms.method, ms.planned, ms.serving_no, ms.served_at, u.name AS staff
         FROM meal_servings ms JOIN students s ON s.id = ms.student_id LEFT JOIN users u ON u.id = ms.served_by
        WHERE ms.meal_date = ? AND ms.meal_code = ? AND (ms.method = 'manual' OR (ms.planned = 0 AND ms.serving_no = 1) OR ms.serving_no > 1) ORDER BY ms.served_at`,
      [date, meal.code]
    ),
    query<{ id: number; full_name: string; room_number: string | null; marked_at: string; warden: string | null }>(
      `SELECT s.id, s.full_name, r.room_number, rp.marked_at, u.name AS warden
         FROM room_presence rp JOIN students s ON s.id = rp.student_id LEFT JOIN rooms r ON r.id = rp.room_id LEFT JOIN users u ON u.id = rp.marked_by
        WHERE rp.round_date = ? AND rp.status = 'absent' ORDER BY r.room_number`,
      [date]
    ),
  ]);
  const cur = date === today ? currentMeal(meals) : null;
  const missedP = paginateArray(missed, sp.missed, 10);
  const extrasP = paginateArray(extras, sp.extras, 10);
  const absentP = paginateArray(absent, sp.absent, 20);
  const keep = { date: sp.date, meal: sp.meal, missed: sp.missed, extras: sp.extras, absent: sp.absent };
  const link = (o: { date?: string; meal?: string }) => `/admin/meals?${new URLSearchParams({ date: o.date ?? date, meal: o.meal ?? meal.code })}`;

  return (
    <>
      <PageHeader
        title="Meals"
        description="Booked vs served for every meal, who missed, and extras served without booking."
        actions={
          <>
            <div className="flex items-center rounded-xl border border-line-strong bg-white">
              <Link href={link({ date: addDays(date, -1) })} className="grid size-10 place-items-center text-muted hover:text-body" aria-label="Previous day">
                <ChevronLeft className="size-4" />
              </Link>
              <span className="min-w-36 px-2 text-center text-sm font-semibold text-body">{date === today ? "Today" : formatDate(date, { weekday: "short", day: "numeric", month: "short" })}</span>
              <Link href={link({ date: addDays(date, 1) })} className={cn("grid size-10 place-items-center text-muted hover:text-body", date >= today && "pointer-events-none opacity-30")} aria-label="Next day">
                <ChevronRight className="size-4" />
              </Link>
            </div>
            <LinkButton href="/admin/headcount" variant="secondary">
              <MoonStar className="size-4" /> Night headcount
            </LinkButton>
          </>
        }
      />

      <MealStatCards stats={stats} currentCode={cur?.code} />

      {tomorrowStats && (
        <div className="mt-6">
          <HeadcountTable stats={tomorrowStats} title={`Tomorrow's headcount · ${formatDate(info.mealDate, { weekday: "short", day: "numeric", month: "short" })}${info.locked ? " · final" : ""}`} />
        </div>
      )}

      <div className="mt-8 mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-2 font-display text-xl font-semibold text-ink-900">Details for</h2>
        {meals.map((m) => (
          <Link key={m.code} href={link({ meal: m.code })} className={buttonClass(m.code === meal.code ? "dark" : "secondary", "sm")}>
            {m.name}
          </Link>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Booked but missed"
            description={ended ? "These parents will be alerted once notifications are switched on (Phase 4)." : "Shown after the meal's serving time ends."}
            action={ended ? <Badge tone={missed.length ? "rose" : "green"} dot>{missed.length}</Badge> : undefined}
          />
          {!ended ? (
            <EmptyState title="Meal not finished yet" />
          ) : missed.length === 0 ? (
            <EmptyState title="Nobody missed this meal" />
          ) : (
            <ul className="divide-y divide-line">
              {missedP.rows.map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-5 py-3">
                  <Avatar name={s.full_name} size="sm" />
                  <Link href={`/admin/students/${s.id}`} className="min-w-0 flex-1 truncate text-sm font-semibold text-body hover:underline">
                    {s.full_name}
                  </Link>
                  <span className="text-xs text-muted">{s.room_number ? `Room ${s.room_number}` : s.reg_no}</span>
                </li>
              ))}
            </ul>
          )}
          {ended && <Pagination {...missedP} path="/admin/meals" params={keep} pageKey="missed" noun={["student", "students"]} />}
        </Card>

        <Card>
          <CardHeader title="Extras, repeats & manual entries" description="Served without a booking, came back for more, or entered by name instead of QR" />
          {extras.length === 0 ? (
            <EmptyState title="None for this meal" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Student</Th>
                  <Th>Type</Th>
                  <Th>Time</Th>
                  <Th>By</Th>
                </tr>
              </thead>
              <tbody>
                {extrasP.rows.map((e) => (
                  <tr key={e.id}>
                    <Td className="font-semibold">{e.full_name}</Td>
                    <Td>
                      <div className="flex gap-1">
                        {e.serving_no > 1 ? <Badge tone="sky">Serving {e.serving_no}</Badge> : !e.planned && <Badge tone="amber">Extra</Badge>}
                        {e.method === "manual" && <Badge tone="violet">Manual</Badge>}
                      </div>
                    </Td>
                    <Td className="text-muted">{e.served_at.slice(11, 16)}</Td>
                    <Td className="text-muted">{e.staff ?? "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          <Pagination {...extrasP} path="/admin/meals" params={keep} pageKey="extras" noun={["entry", "entries"]} />
        </Card>

        {date === today && (
          <Card className="xl:col-span-2">
            <CardHeader title="Absent from room at tonight's round" description="Marked absent by the warden without approved leave" action={<Badge tone={absent.length ? "rose" : "green"} dot>{absent.length}</Badge>} />
            {absent.length === 0 ? (
              <EmptyState icon={<UserX className="size-6" />} title="No absences recorded tonight" />
            ) : (
              <ul className="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0">
                {absentP.rows.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                    <Avatar name={a.full_name} size="sm" />
                    <Link href={`/admin/students/${a.id}`} className="min-w-0 flex-1 truncate text-sm font-semibold text-body hover:underline">
                      {a.full_name}
                    </Link>
                    <span className="text-xs text-muted">
                      Room {a.room_number} · {a.marked_at.slice(11, 16)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Pagination {...absentP} path="/admin/meals" params={keep} pageKey="absent" noun={["student", "students"]} />
          </Card>
        )}
      </div>
    </>
  );
}
