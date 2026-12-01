import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query } from "@/lib/db";
import { itemOptions, qty } from "@/lib/inventory";
import { currentMeal, formatTime, getMeals, localDate, MEAL_SHORT, nextMeal } from "@/lib/meals";
import { cn } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { IssueForm } from "./issue-form";
import { paginateArray } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { mealTone } from "./meal-tone";

export const metadata: Metadata = { title: "Issue to kitchen" };

export default async function IssuePage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requirePage("inventory", "edit");
  const [items, meals, todays] = await Promise.all([
    itemOptions(),
    getMeals(),
    query<{ id: number; item_id: number; name: string; unit: string; qty_change: number; meal_code: string | null; created_at: string }>(
      `SELECT t.id, t.item_id, i.name, i.unit, t.qty_change, t.meal_code, t.created_at FROM stock_transactions t JOIN inventory_items i ON i.id = t.item_id
        WHERE t.type = 'issue' AND t.txn_date = ? ORDER BY t.id DESC`,
      [localDate()]
    ),
  ]);
  const suggested = currentMeal(meals) ?? nextMeal(meals);
  const paged = paginateArray(todays, (await searchParams).page, 10);

  // Today's issues per meal (in meal order, "General" last)
  const byMeal = [...meals.map((m) => m.code as string), null]
    .map((code) => ({ code, name: code ? MEAL_SHORT[code] ?? code : "General", n: todays.filter((t) => (t.meal_code ?? null) === code).length }))
    .filter((m) => m.n > 0);
  const timeOf = (dt: string) => (dt && dt.length >= 16 ? formatTime(dt.slice(11, 16)) : "");

  return (
    <>
      <PageHeader
        title="Issue to kitchen"
        description="Record what is taken out of the store for cooking, e.g. 10 kg rice for lunch. Stock goes down straight away."
        crumbs={[{ label: "Inventory", href: "/canteen/inventory" }, { label: "Issue to kitchen" }]}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <IssueForm
          items={items.map((i) => ({ ...i, stock: Number(i.stock) }))}
          meals={meals.map((m) => ({ code: m.code, name: m.name, time: `${formatTime(m.start_time)} – ${formatTime(m.end_time)}` }))}
          defaultMeal={suggested?.code ?? ""}
          issuedToday={todays.map((t) => ({ itemId: t.item_id, meal: t.meal_code, qty: -Number(t.qty_change) }))}
        />
        <Card className="h-fit min-w-0 overflow-hidden">
          <CardHeader title="Issued today" description={`${todays.length} entr${todays.length === 1 ? "y" : "ies"}`} />
          {todays.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <span className="grid size-11 place-items-center rounded-full bg-canvas text-ink-400 ring-1 ring-line">
                <ClipboardList className="size-5" />
              </span>
              <p className="mt-2 text-sm font-semibold text-body">Nothing issued yet today</p>
              <p className="text-xs text-muted">Entries show here as soon as you issue them.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5 border-b border-line/80 px-5 py-3">
                {byMeal.map((m) => (
                  <span key={m.code ?? "general"} className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1 text-xs font-semibold text-body ring-1 ring-line">
                    <span className={cn("size-2 rounded-full", mealTone(m.code).dot)} />
                    {m.name} <span className="num text-muted">{m.n}</span>
                  </span>
                ))}
              </div>
              <ul className="divide-y divide-line/70">
                {paged.rows.map((t) => {
                  const tone = mealTone(t.meal_code);
                  return (
                    <li key={t.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                      <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white", tone.tile)}>
                        <tone.icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <Link href={`/canteen/inventory/items/${t.item_id}`} className="block truncate font-semibold text-body hover:text-brand-700">
                          {t.name}
                        </Link>
                        <span className="block truncate text-xs text-muted">
                          {t.meal_code ? MEAL_SHORT[t.meal_code] : "General"}
                          {timeOf(t.created_at) ? ` · ${timeOf(t.created_at)}` : ""}
                        </span>
                      </span>
                      <span className="num shrink-0 font-semibold text-body">−{qty(-t.qty_change, t.unit)}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {paged.pages > 1 && <Pagination {...paged} path="/canteen/inventory/issue" noun={["entry", "entries"]} />}
        </Card>
      </div>
    </>
  );
}
