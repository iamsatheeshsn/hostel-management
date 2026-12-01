import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Hourglass, IndianRupee, Package, PackagePlus, Search, ShieldCheck, TrendingDown } from "lucide-react";
import { perms, requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { categories, money, qty, stockLevels, stockStatus, type StockRow } from "@/lib/inventory";
import { addDays, localDate } from "@/lib/meals";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { EmptyState, Table, Td, Th } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { InventoryHeader } from "./inventory-tabs";
import { AdjustButton } from "./stock-forms";
import { paginateArray } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";

export const metadata: Metadata = { title: "Inventory" };

/** Days of kitchen use the average is taken over. */
const USE_DAYS = 14;

function daysAgo(d: string | null) {
  if (!d) return null;
  const diff = Math.round((new Date(`${localDate()}T00:00:00`).getTime() - new Date(`${d}T00:00:00`).getTime()) / 86400000);
  return diff === 0 ? "today" : diff === 1 ? "yesterday" : `${diff} days ago`;
}

type Row = StockRow & { perDay: number; lasts: number | null };

const lastsText = (d: number | null) => (d === null ? "—" : d < 1 ? "under a day" : d >= 60 ? "60+ days" : `${Math.floor(d)} day${Math.floor(d) === 1 ? "" : "s"}`);

const TONE = {
  out: { text: "text-rose-600", bar: "bg-rose-500", label: "Out of stock", chip: "bg-rose-50 text-rose-700 ring-rose-200" },
  low: { text: "text-saffron-700", bar: "bg-saffron-500", label: "Low", chip: "bg-saffron-50 text-saffron-800 ring-saffron-200" },
  ok: { text: "text-ink-900", bar: "bg-emerald-500", label: "OK", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};

export default async function StockPage({ searchParams }: { searchParams: Promise<{ cat?: string; q?: string; low?: string; page?: string }> }) {
  await requirePage("inventory");
  const may = await perms("inventory");
  const sp = await searchParams;
  const catId = Number(sp.cat) || undefined;
  const q = (sp.q ?? "").trim();
  const today = localDate();
  const [rows, all, cats, month, used] = await Promise.all([
    stockLevels({ categoryId: catId, q: q || undefined }),
    stockLevels(),
    categories(),
    queryOne<{ spend: number; bills: number; pending: number; nobill: number }>(
      `SELECT COALESCE(SUM(total_amount), 0) AS spend, COUNT(*) AS bills,
              (SELECT COUNT(*) FROM purchases WHERE status = 'pending') AS pending,
              (SELECT COUNT(*) FROM purchases WHERE status = 'pending' AND no_bill_reason IS NOT NULL) AS nobill
         FROM purchases WHERE purchase_date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')`
    ),
    query<{ item_id: number; used: number }>(
      "SELECT item_id, -SUM(qty_change) AS used FROM stock_transactions WHERE type = 'issue' AND txn_date > ? GROUP BY item_id",
      [addDays(today, -USE_DAYS)]
    ),
  ]);
  const usedBy = new Map(used.map((u) => [u.item_id, Number(u.used) / USE_DAYS]));
  const withUse = (r: StockRow): Row => {
    const perDay = usedBy.get(r.id) ?? 0;
    return { ...r, perDay, lasts: perDay > 0 ? Math.max(0, Number(r.stock)) / perDay : null };
  };
  const everything = all.map(withUse);
  const counts = { out: 0, low: 0, ok: 0 };
  everything.forEach((r) => counts[stockStatus(r)]++);
  const lowCount = counts.out + counts.low;
  const soon = everything
    .filter((r) => r.lasts !== null && r.lasts < 7)
    .sort((a, b) => (a.lasts ?? 0) - (b.lasts ?? 0))
    .slice(0, 6);
  const catCount = (id: number) => all.filter((r) => r.category_id === id).length;

  const list = rows.map(withUse);
  const paged = paginateArray(sp.low ? list.filter((r) => stockStatus(r) !== "ok") : list, sp.page, 20);
  const shown = paged.rows;
  const link = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    Object.entries({ cat: catId, q, low: sp.low, ...o }).forEach(([k, v]) => v && p.set(k, String(v)));
    return `/canteen/inventory${p.size ? `?${p}` : ""}`;
  };
  const chip = (on: boolean) =>
    cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition", on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body");

  return (
    <>
      <InventoryHeader active="stock" title="Inventory" description="What's in the store right now. Stock goes up with purchases and down when issued to the kitchen." />

      {/* Summary */}
      <div className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-muted">Stock health</p>
              <p className="mt-0.5 font-display text-2xl font-semibold text-ink-900">
                {lowCount ? (
                  <>
                    <span className="text-rose-600">{lowCount}</span> of {all.length} items need buying
                  </>
                ) : (
                  <>All {all.length} items are above minimum</>
                )}
              </p>
            </div>
            <span className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-lg shadow-brand-500/30">
              <Package className="size-5" />
            </span>
          </div>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-canvas ring-1 ring-inset ring-line">
            {(["out", "low", "ok"] as const).map((k) => (counts[k] ? <span key={k} className={TONE[k].bar} style={{ width: `${(counts[k] / Math.max(1, all.length)) * 100}%` }} /> : null))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["out", "low", "ok"] as const).map((k) => (
              <Link
                key={k}
                href={k === "ok" ? link({ low: undefined, page: undefined }) : link({ low: "1", page: undefined })}
                className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 transition hover:brightness-95", TONE[k].chip)}
              >
                <span className={cn("size-2 rounded-full", TONE[k].bar)} />
                {counts[k]} {k === "ok" ? "OK" : TONE[k].label.toLowerCase()}
              </Link>
            ))}
            <span className="ml-auto text-xs text-muted">{cats.length} categories</span>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line/80 pt-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-saffron-50 text-saffron-700 ring-1 ring-saffron-100">
                <IndianRupee className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="num truncate text-lg font-semibold text-ink-900">{money(month?.spend)}</p>
                <p className="truncate text-xs text-muted">
                  {formatDate(today, { month: "long" })} · {month?.bills ?? 0} bills
                </p>
              </div>
            </div>
            <Link href="/canteen/inventory/purchases?f=pending" className="group flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700 ring-1 ring-sky-100">
                <ShieldCheck className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="num truncate text-lg font-semibold text-ink-900 group-hover:text-brand-700">{month?.pending ?? 0} to check</p>
                <p className="truncate text-xs text-muted">{month?.nobill ?? 0} without a bill</p>
              </div>
            </Link>
          </div>
        </Card>

        <Card className="flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line/80 bg-gradient-to-r from-rose-50/70 via-white to-white px-5 py-3.5">
            <p className="flex items-center gap-2 font-semibold text-ink-900">
              <Hourglass className="size-4 text-rose-500" /> Running out soon
            </p>
            <span className="text-[11px] text-muted">at the last {USE_DAYS} days&apos; use</span>
          </div>
          {soon.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
              <span className="grid size-11 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <ShieldCheck className="size-5" />
              </span>
              <p className="mt-2 text-sm font-semibold text-body">Nothing runs out this week</p>
              <p className="text-xs text-muted">Every item in use has a week or more left.</p>
            </div>
          ) : (
            <ul className="flex-1 divide-y divide-line/70">
              {soon.map((r) => {
                const st = stockStatus(r);
                return (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-2.5">
                    <Link href={`/canteen/inventory/items/${r.id}`} className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-body hover:text-brand-700">{r.name}</p>
                      <p className="truncate text-xs text-muted">
                        {qty(r.stock, r.unit)} left · uses {qty(r.perDay, r.unit)}/day
                      </p>
                    </Link>
                    <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1", (r.lasts ?? 0) < 2 || st === "out" ? TONE.out.chip : TONE.low.chip)}>
                      {st === "out" ? "Out" : lastsText(r.lasts)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {may.add && soon.length > 0 && (
            <Link href="/canteen/inventory/purchases/new" className="flex items-center justify-center gap-2 border-t border-line/80 py-2.5 text-sm font-semibold text-brand-700 transition hover:bg-brand-50/50">
              <PackagePlus className="size-4" /> Record a purchase <ArrowRight className="size-3.5" />
            </Link>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        {/* Filters */}
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
            <Link href={link({ cat: undefined, page: undefined })} className={chip(!catId)}>
              All <span className="opacity-60">{all.length}</span>
            </Link>
            {lowCount > 0 && (
              <Link href={link({ low: sp.low ? undefined : "1", page: undefined })} className={cn(chip(!!sp.low), !sp.low && "text-rose-700 ring-rose-200")}>
                <AlertTriangle className="size-3.5" /> Low only <span className="opacity-60">{lowCount}</span>
              </Link>
            )}
            <span className="mx-1 w-px shrink-0 bg-line" aria-hidden />
            {cats.map((c) => (
              <Link key={c.id} href={link({ cat: c.id, page: undefined })} className={chip(catId === c.id)}>
                {c.name} <span className="opacity-60">{catCount(c.id)}</span>
              </Link>
            ))}
          </div>
          <form className="relative w-full shrink-0 lg:w-64" action="/canteen/inventory">
            {catId && <input type="hidden" name="cat" value={catId} />}
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
            <input name="q" defaultValue={q} placeholder="Search items…" className="h-10 w-full rounded-xl border border-line-strong bg-white pl-10 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100" />
          </form>
        </div>
        {sp.low && (
          <div className="flex items-center justify-between border-b border-line bg-rose-50/60 px-5 py-2.5 text-sm text-rose-800">
            Showing low and out-of-stock items only
            <Link href={link({ low: undefined })} className="font-semibold">
              Show all
            </Link>
          </div>
        )}

        {shown.length === 0 ? (
          <EmptyState icon={<Package className="size-6" />} title="No items here" description="Add items under Items & suppliers." action={<LinkButton href="/canteen/inventory/items">Manage items</LinkButton>} />
        ) : (
          <>
            {/* Phones: one card per item */}
            <ul className="divide-y divide-line md:hidden">
              {shown.map((r) => {
                const st = stockStatus(r);
                const ratio = r.min_stock > 0 ? Math.min(100, (r.stock / (r.min_stock * 3)) * 100) : r.stock > 0 ? 100 : 0;
                return (
                  <li key={r.id} className="px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <Link href={`/canteen/inventory/items/${r.id}`} className="min-w-0">
                        <p className="truncate font-semibold text-body">{r.name}</p>
                        <p className="truncate text-xs text-muted">
                          {r.category}
                          {r.perishable ? " · perishable" : ""}
                        </p>
                      </Link>
                      <p className="shrink-0 text-right">
                        <span className={cn("num text-xl font-semibold", TONE[st].text)}>{qty(r.stock)}</span>
                        <span className="ml-1 text-xs text-muted">{r.unit}</span>
                      </p>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-canvas">
                      <div className={cn("h-full rounded-full", TONE[st].bar)} style={{ width: `${Math.max(st === "out" ? 0 : 4, ratio)}%` }} />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11.5px] text-muted">
                      <span>
                        <span className={cn("font-semibold", TONE[st].text)}>{TONE[st].label}</span> · min {qty(r.min_stock, r.unit)}
                        {r.lasts !== null ? ` · lasts ${lastsText(r.lasts)}` : ""}
                      </span>
                      {may.edit && <AdjustButton item={{ id: r.id, name: r.name, unit: r.unit, stock: Number(r.stock) }} />}
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Larger screens: table */}
            <Table className="hidden md:block">
              <thead>
                <tr>
                  <Th>Item</Th>
                  <Th className="text-right">In stock</Th>
                  <Th>Level</Th>
                  <Th>Daily use</Th>
                  <Th>Last bought</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const st = stockStatus(r);
                  const ratio = r.min_stock > 0 ? Math.min(100, (r.stock / (r.min_stock * 3)) * 100) : r.stock > 0 ? 100 : 0;
                  const ago = daysAgo(r.last_purchase);
                  return (
                    <tr key={r.id} className={cn("hover:bg-canvas/60", st === "out" && "bg-rose-50/40")}>
                      <Td>
                        <Link href={`/canteen/inventory/items/${r.id}`} className="group block">
                          <span className="flex items-center gap-2 font-semibold text-body group-hover:text-brand-700">
                            {r.name}
                            {r.perishable ? <Badge tone="sky">Perishable</Badge> : null}
                          </span>
                          <span className="text-xs text-muted">{r.category}</span>
                        </Link>
                      </Td>
                      <Td className="text-right">
                        <span className={cn("num text-xl font-semibold", TONE[st].text)}>{qty(r.stock)}</span>
                        <span className="ml-1 text-xs text-muted">{r.unit}</span>
                      </Td>
                      <Td className="w-44">
                        <div className="h-2 overflow-hidden rounded-full bg-canvas">
                          <div className={cn("h-full rounded-full", TONE[st].bar)} style={{ width: `${Math.max(st === "out" ? 0 : 4, ratio)}%` }} />
                        </div>
                        <p className="mt-1 whitespace-nowrap text-[11px] text-muted">
                          <span className={cn(st !== "ok" && "font-semibold", TONE[st].text)}>{TONE[st].label}</span> · min {qty(r.min_stock, r.unit)}
                        </p>
                      </Td>
                      <Td className="whitespace-nowrap">
                        {r.perDay > 0 ? (
                          <>
                            <span className="flex items-center gap-1 text-sm text-body">
                              <TrendingDown className="size-3.5 text-muted" /> {qty(r.perDay, r.unit)}/day
                            </span>
                            <span className={cn("text-xs", r.lasts !== null && r.lasts < 3 ? "font-semibold text-rose-600" : r.lasts !== null && r.lasts < 7 ? "font-semibold text-saffron-700" : "text-muted")}>
                              Lasts {lastsText(r.lasts)}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs text-muted">Not used lately</span>
                        )}
                      </Td>
                      <Td className="whitespace-nowrap">
                        {ago ? (
                          <>
                            <span className={cn("text-sm", r.perishable && r.last_purchase && ago.includes("days") && Number(ago.split(" ")[0]) >= 3 ? "font-semibold text-saffron-700" : "text-body")}>{ago}</span>
                            {r.last_rate != null && (
                              <span className="block text-xs text-muted">
                                {money(r.last_rate, 2)} / {r.unit}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </Td>
                      <Td className="text-right">{may.edit && <AdjustButton item={{ id: r.id, name: r.name, unit: r.unit, stock: Number(r.stock) }} />}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </>
        )}
        <Pagination {...paged} path="/canteen/inventory" params={{ cat: sp.cat, q, low: sp.low }} noun={["item", "items"]} />
      </Card>
    </>
  );
}
