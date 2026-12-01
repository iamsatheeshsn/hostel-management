import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, IndianRupee, Package, Search, ShieldCheck } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { queryOne } from "@/lib/db";
import { categories, money, qty, stockLevels, stockStatus } from "@/lib/inventory";
import { localDate } from "@/lib/meals";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { EmptyState, StatCard, Table, Td, Th } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { InventoryHeader } from "./inventory-tabs";
import { AdjustButton } from "./stock-forms";
import { paginateArray } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Inventory" };

function daysAgo(d: string | null) {
  if (!d) return null;
  const diff = Math.round((new Date(`${localDate()}T00:00:00`).getTime() - new Date(`${d}T00:00:00`).getTime()) / 86400000);
  return diff === 0 ? "today" : diff === 1 ? "yesterday" : `${diff} days ago`;
}

export default async function StockPage({ searchParams }: { searchParams: Promise<{ cat?: string; q?: string; low?: string; page?: string }> }) {
  await requirePage("inventory");
  const may = await perms("inventory");
  const sp = await searchParams;
  const catId = Number(sp.cat) || undefined;
  const q = (sp.q ?? "").trim();
  const [rows, cats, month] = await Promise.all([
    stockLevels({ categoryId: catId, q: q || undefined }),
    categories(),
    queryOne<{ spend: number; pending: number; nobill: number }>(
      `SELECT COALESCE(SUM(total_amount), 0) AS spend,
              (SELECT COUNT(*) FROM purchases WHERE status = 'pending') AS pending,
              (SELECT COUNT(*) FROM purchases WHERE status = 'pending' AND no_bill_reason IS NOT NULL) AS nobill
         FROM purchases WHERE purchase_date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')`
    ),
  ]);
  const all = catId || q ? await stockLevels() : rows;
  const low = all.filter((r) => stockStatus(r) !== "ok");
  const paged = paginateArray(sp.low ? rows.filter((r) => stockStatus(r) !== "ok") : rows, sp.page, 20);
  const shown = paged.rows;
  const link = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    Object.entries({ cat: catId, q, low: sp.low, ...o }).forEach(([k, v]) => v && p.set(k, String(v)));
    return `/canteen/inventory${p.size ? `?${p}` : ""}`;
  };

  return (
    <>
      <InventoryHeader active="stock" title="Inventory" description="What's in the store right now. Stock goes up with purchases and down when issued to the kitchen." />

      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Items tracked" value={all.length} sub={`${cats.length} categories`} icon={<Package className="size-[18px]" />} />
        <StatCard label="Low or out of stock" value={low.length} sub={low.length ? "Needs buying soon" : "All items above minimum"} icon={<AlertTriangle className="size-[18px]" />} accent={low.length ? "rose" : "brand"} />
        <StatCard label="Purchases this month" value={money(month?.spend)} sub={formatDate(localDate(), { month: "long", year: "numeric" })} icon={<IndianRupee className="size-[18px]" />} accent="saffron" />
        <StatCard label="Awaiting admin check" value={month?.pending ?? 0} sub={`${month?.nobill ?? 0} without a bill`} icon={<ShieldCheck className="size-[18px]" />} accent="sky" />
      </div>

      {low.length > 0 && !sp.low && (
        <Link href={link({ low: "1" })} className="mb-5 flex items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200 transition hover:bg-rose-100">
          <AlertTriangle className="size-5 shrink-0 text-rose-600" />
          <span className="flex-1">
            <b>{low.length} item{low.length > 1 ? "s" : ""}</b> at or below minimum: {low.slice(0, 5).map((r) => r.name).join(", ")}
            {low.length > 5 ? "…" : ""}
          </span>
          <span className="font-semibold">Show →</span>
        </Link>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            <Link href={link({ cat: undefined })} className={cn("whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition", !catId ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body")}>
              All
            </Link>
            {cats.map((c) => (
              <Link key={c.id} href={link({ cat: c.id })} className={cn("whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition", catId === c.id ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body")}>
                {c.name}
              </Link>
            ))}
          </div>
          <form className="relative w-full lg:w-64" action="/canteen/inventory">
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
          <Table>
            <thead>
              <tr>
                <Th>Item</Th>
                <Th className="text-right">In stock</Th>
                <Th>Level</Th>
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
                  <tr key={r.id} className="hover:bg-canvas/60">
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
                      <span className={cn("num text-xl font-semibold", st === "out" ? "text-rose-600" : st === "low" ? "text-saffron-600" : "text-ink-900")}>{qty(r.stock)}</span>
                      <span className="ml-1 text-xs text-muted">{r.unit}</span>
                    </Td>
                    <Td className="w-48">
                      <div className="h-2 overflow-hidden rounded-full bg-canvas">
                        <div className={cn("h-full rounded-full", st === "out" ? "bg-rose-500" : st === "low" ? "bg-saffron-500" : "bg-brand-500")} style={{ width: `${Math.max(st === "out" ? 0 : 4, ratio)}%` }} />
                      </div>
                      <p className="mt-1 whitespace-nowrap text-[11px] text-muted">
                        {st === "out" ? <span className="font-semibold text-rose-600">Out of stock</span> : st === "low" ? <span className="font-semibold text-saffron-700">Low</span> : "OK"} · min {qty(r.min_stock, r.unit)}
                      </p>
                    </Td>
                    <Td className="whitespace-nowrap">
                      {ago ? (
                        <>
                          <span className={cn("text-sm", r.perishable && r.last_purchase && ago.includes("days") && Number(ago.split(" ")[0]) >= 3 ? "font-semibold text-saffron-700" : "text-body")}>{ago}</span>
                          {r.last_rate != null && <span className="block text-xs text-muted">{money(r.last_rate, 2)} / {r.unit}</span>}
                        </>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </Td>
                    <Td className="text-right">
                      {may.edit && <AdjustButton item={{ id: r.id, name: r.name, unit: r.unit, stock: Number(r.stock) }} />}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
        <Pagination {...paged} path="/canteen/inventory" params={{ cat: sp.cat, q, low: sp.low }} noun={["item", "items"]} />
      </Card>
    </>
  );
}
