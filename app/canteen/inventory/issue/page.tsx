import type { Metadata } from "next";
import { requirePage } from "@/lib/rbac";
import { query } from "@/lib/db";
import { itemOptions, qty } from "@/lib/inventory";
import { currentMeal, getMeals, localDate, MEAL_SHORT, nextMeal } from "@/lib/meals";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { IssueForm } from "./issue-form";
import { paginateArray } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";

export const metadata: Metadata = { title: "Issue to kitchen" };

export default async function IssuePage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requirePage("inventory", "edit");
  const [items, meals, todays] = await Promise.all([
    itemOptions(),
    getMeals(),
    query<{ id: number; name: string; unit: string; qty_change: number; meal_code: string | null; created_at: string }>(
      `SELECT t.id, i.name, i.unit, t.qty_change, t.meal_code, t.created_at FROM stock_transactions t JOIN inventory_items i ON i.id = t.item_id
        WHERE t.type = 'issue' AND t.txn_date = ? ORDER BY t.id DESC`,
      [localDate()]
    ),
  ]);
  const suggested = currentMeal(meals) ?? nextMeal(meals);
  const paged = paginateArray(todays, (await searchParams).page, 10);
  return (
    <>
      <PageHeader
        title="Issue to kitchen"
        description="Record what is taken out of the store for cooking, e.g. 10 kg rice for lunch. Stock goes down straight away."
        crumbs={[{ label: "Inventory", href: "/canteen/inventory" }, { label: "Issue to kitchen" }]}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <IssueForm items={items.map((i) => ({ ...i, stock: Number(i.stock) }))} meals={meals.map((m) => ({ code: m.code, name: m.name }))} defaultMeal={suggested?.code ?? ""} />
        <Card className="h-fit overflow-hidden">
          <CardHeader title="Issued today" description={`${todays.length} entr${todays.length === 1 ? "y" : "ies"}`} />
          {todays.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted">Nothing issued yet today.</p>
          ) : (
            <ul className="divide-y divide-line">
              {paged.rows.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                  <span>
                    <span className="font-semibold text-body">{t.name}</span>
                    <span className="text-muted"> · {t.meal_code ? MEAL_SHORT[t.meal_code] : "General"}</span>
                  </span>
                  <span className="tabular-nums text-body">{qty(-t.qty_change, t.unit)}</span>
                </li>
              ))}
            </ul>
          )}
          {paged.pages > 1 && <Pagination {...paged} path="/canteen/inventory/issue" noun={["entry", "entries"]} />}
        </Card>
      </div>
    </>
  );
}
