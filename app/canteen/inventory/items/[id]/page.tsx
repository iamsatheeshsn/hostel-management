import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowDownToLine, CalendarClock, Flag, Hourglass, IndianRupee, Leaf, PackagePlus, ShoppingBasket, SlidersHorizontal, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { money, qty, stockStatus, TXN_LABEL } from "@/lib/inventory";
import { addDays, localDate, MEAL_SHORT } from "@/lib/meals";
import { cn, formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/misc";
import { AdjustButton } from "../../stock-forms";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { perms } from "@/lib/rbac";
import { agoText, lastsText, LevelBar, TONE, USE_DAYS } from "../ui";

export const metadata: Metadata = { title: "Item history" };

type Txn = { id: number; txn_date: string; type: string; qty_change: number; meal_code: string | null; purchase_id: number | null; reason: string | null; user: string | null; running: number };

const LOSS = { icon: AlertTriangle, tile: "bg-rose-50 text-rose-600 ring-rose-200", amount: "text-rose-600" };
const KIND: Record<string, { icon: LucideIcon; tile: string; amount: string }> = {
  opening: { icon: Flag, tile: "bg-sky-50 text-sky-600 ring-sky-200", amount: "text-sky-700" },
  purchase: { icon: PackagePlus, tile: "bg-emerald-50 text-emerald-600 ring-emerald-200", amount: "text-emerald-700" },
  issue: { icon: ArrowDownToLine, tile: "bg-saffron-50 text-saffron-700 ring-saffron-200", amount: "text-ink-900" },
  spoiled: LOSS,
  damaged: LOSS,
  expired: LOSS,
  correction: { icon: SlidersHorizontal, tile: "bg-violet-50 text-violet-600 ring-violet-200", amount: "text-violet-700" },
};

const signed = (n: number, unit?: string) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${qty(Math.abs(Number(n)), unit)}`;

export default async function ItemLedger({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }) {
  await requirePage("inventory");
  const may = await perms("inventory");
  const id = Number((await params).id);
  const item = await queryOne<{ id: number; name: string; unit: string; category: string; min_stock: number; perishable: number; is_active: number; stock: number }>(
    `SELECT i.id, i.name, i.unit, c.name AS category, i.min_stock, i.perishable, i.is_active, COALESCE((SELECT SUM(qty_change) FROM stock_transactions WHERE item_id = i.id), 0) AS stock
       FROM inventory_items i JOIN item_categories c ON c.id = i.category_id WHERE i.id = ?`,
    [id]
  );
  if (!item) notFound();
  const today = localDate();
  const [paged, month, use, buys] = await Promise.all([
    paginate<Txn>(
      `SELECT t.id, t.txn_date, t.type, t.qty_change, t.meal_code, t.purchase_id, t.reason, u.name AS user,
              SUM(t.qty_change) OVER (ORDER BY t.txn_date, t.id) AS running
         FROM stock_transactions t LEFT JOIN users u ON u.id = t.created_by WHERE t.item_id = ? ORDER BY t.txn_date DESC, t.id DESC`,
      [id],
      (await searchParams).page,
      20
    ),
    queryOne<{ bought: number; used: number; spend: number }>(
      `SELECT COALESCE(SUM(CASE WHEN type='purchase' THEN qty_change END), 0) AS bought,
              COALESCE(-SUM(CASE WHEN type='issue' THEN qty_change END), 0) AS used,
              (SELECT COALESCE(SUM(pi.amount), 0) FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id
                WHERE pi.item_id = ? AND p.purchase_date >= CURDATE() - INTERVAL 30 DAY) AS spend
         FROM stock_transactions WHERE item_id = ? AND txn_date >= CURDATE() - INTERVAL 30 DAY`,
      [id, id]
    ),
    // Kitchen use over the last USE_DAYS days, worked out the same way as the Stock page
    queryOne<{ used: number }>("SELECT COALESCE(-SUM(qty_change), 0) AS used FROM stock_transactions WHERE item_id = ? AND type = 'issue' AND txn_date > ?", [id, addDays(today, -USE_DAYS)]),
    query<{ id: number; purchase_id: number; purchase_date: string; quantity: number; rate: number; amount: number; status: string; supplier: string | null }>(
      `SELECT pi.id, pi.purchase_id, p.purchase_date, pi.quantity, pi.rate, pi.amount, p.status, s.name AS supplier
         FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id LEFT JOIN suppliers s ON s.id = p.supplier_id
        WHERE pi.item_id = ? ORDER BY p.purchase_date DESC, pi.id DESC LIMIT 10`,
      [id]
    ),
  ]);
  const txns = paged.rows;

  const stock = Number(item.stock);
  const min = Number(item.min_stock);
  const st = stockStatus({ stock, min_stock: min });
  const perDay = Number(use?.used ?? 0) / USE_DAYS;
  const lasts = perDay > 0 ? Math.max(0, stock) / perDay : null;
  const off = !item.is_active;
  const used30 = Number(month?.used ?? 0);

  // Price trend: oldest to newest
  const rates = [...buys].reverse().map((b) => Number(b.rate));
  const lastRate = rates.at(-1);
  const prevRate = rates.at(-2);
  const change = lastRate != null && prevRate ? ((lastRate - prevRate) / prevRate) * 100 : null;
  const lo = rates.length ? Math.min(...rates) : 0;
  const hi = rates.length ? Math.max(...rates) : 0;
  const points = rates.map((r, i) => `${rates.length === 1 ? 50 : (i / (rates.length - 1)) * 100},${hi === lo ? 16 : 28 - ((r - lo) / (hi - lo)) * 24}`).join(" ");

  // Movements grouped by day (newest first)
  const days: { date: string; rows: Txn[]; net: number }[] = [];
  txns.forEach((t) => {
    const d = t.txn_date.slice(0, 10);
    const g = days.at(-1);
    if (g && g.date === d) {
      g.rows.push(t);
      g.net += Number(t.qty_change);
    } else days.push({ date: d, rows: [t], net: Number(t.qty_change) });
  });
  const dayLabel = (d: string) =>
    d === today ? "Today" : d === addDays(today, -1) ? "Yesterday" : formatDate(d, { weekday: "short", day: "numeric", month: "short", ...(d.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" } : {}) });

  return (
    <>
      <PageHeader
        title={item.name}
        description={`${item.category} · minimum ${qty(item.min_stock, item.unit)}`}
        crumbs={[{ label: "Inventory", href: "/canteen/inventory" }, { label: "Items", href: "/canteen/inventory/items" }, { label: item.name }]}
        actions={may.edit && <AdjustButton item={{ id: item.id, name: item.name, unit: item.unit, stock: Number(item.stock) }} />}
      />

      {/* Stock now */}
      <Card className="mb-6 grid overflow-hidden lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="p-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="violet">{item.category}</Badge>
            <Badge>Counted in {item.unit}</Badge>
            {item.perishable ? (
              <Badge tone="sky">
                <Leaf className="size-3" /> Perishable
              </Badge>
            ) : null}
            {off && <Badge tone="rose">Switched off</Badge>}
          </div>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-muted">In stock now</p>
              <p className="mt-0.5 flex items-baseline gap-1.5">
                <span className={cn("num text-[2.5rem] font-semibold leading-none tracking-tight", TONE[st].text)}>{qty(stock)}</span>
                <span className="text-sm font-medium text-muted">{item.unit}</span>
              </p>
            </div>
            <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1", TONE[st].chip)}>
              <span className={cn("size-2 rounded-full", TONE[st].bar)} />
              {st === "ok" ? "Above minimum" : st === "low" ? "At or below minimum" : "Out of stock"}
            </span>
          </div>
          <LevelBar stock={stock} min={min} status={st} marker className="mt-4 h-3" />
          <div className="mt-1.5 flex justify-between text-[11px] text-muted">
            <span>0</span>
            <span>
              minimum <span className="font-semibold text-body">{qty(min, item.unit)}</span>
            </span>
            <span>{qty(min * 3, item.unit)}+</span>
          </div>
          <div className="mt-4 grid gap-3 border-t border-line/80 pt-4 sm:grid-cols-2">
            <div className="flex items-center gap-3">
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl ring-1", lasts !== null && lasts < 3 ? "bg-rose-50 text-rose-600 ring-rose-100" : lasts !== null && lasts < 7 ? "bg-saffron-50 text-saffron-700 ring-saffron-100" : "bg-emerald-50 text-emerald-600 ring-emerald-100")}>
                <Hourglass className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink-900">{lasts === null ? "Not used lately" : `Lasts ${lastsText(lasts)}`}</p>
                <p className="truncate text-xs text-muted">{perDay > 0 ? `at ${qty(perDay, item.unit)}/day · last ${USE_DAYS} days` : `nothing issued in ${USE_DAYS} days`}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600 ring-1 ring-sky-100">
                <CalendarClock className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink-900">{buys[0] ? `Bought ${agoText(buys[0].purchase_date)}` : "Never bought"}</p>
                <p className="truncate text-xs text-muted">{buys[0] ? `${money(buys[0].rate, 2)}/${item.unit}${buys[0].supplier ? ` · ${buys[0].supplier}` : ""}` : "No purchases recorded"}</p>
              </div>
            </div>
          </div>
        </div>
        <div className="border-t border-line/80 bg-canvas/40 p-5 lg:border-l lg:border-t-0">
          <p className="text-[13px] font-semibold text-muted">Last 30 days</p>
          <div className="mt-3 grid grid-cols-3 gap-2 lg:grid-cols-1">
            {[
              { label: "Bought", value: qty(month?.bought ?? 0), unit: item.unit, icon: PackagePlus, cls: "bg-emerald-50 text-emerald-600 ring-emerald-100" },
              { label: "Issued to kitchen", value: qty(used30), unit: `${item.unit} · ${qty(used30 / 30)}/day`, icon: ArrowDownToLine, cls: "bg-saffron-50 text-saffron-700 ring-saffron-100" },
              { label: "Spent", value: money(month?.spend), unit: "", icon: IndianRupee, cls: "bg-violet-50 text-violet-600 ring-violet-100" },
            ].map((s) => (
              <div key={s.label} className="flex min-w-0 flex-col gap-2 rounded-2xl bg-white p-3 ring-1 ring-line/80 lg:flex-row lg:items-center lg:gap-3">
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl ring-1", s.cls)}>
                  <s.icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[11.5px] font-semibold text-muted">{s.label}</p>
                  <p className="truncate">
                    <span className="num text-lg font-semibold text-ink-900">{s.value}</span>
                    {s.unit && <span className="ml-1 text-xs text-muted">{s.unit}</span>}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* Stock movements */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader title="Stock history" description="Every movement in and out of the store, newest first" />
          {days.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted">No stock movements yet.</p>
          ) : (
            days.map((g) => (
              <section key={g.date}>
                <div className="flex items-center justify-between gap-3 border-b border-line/80 bg-canvas/70 px-4 py-2 sm:px-5">
                  <p className="text-xs font-bold text-body">
                    {dayLabel(g.date)}
                    {(g.date === today || g.date === addDays(today, -1)) && <span className="ml-1.5 font-medium text-muted">{formatDate(g.date, { day: "numeric", month: "short" })}</span>}
                  </p>
                  <p className="text-[11px] text-muted">
                    net <span className={cn("num font-semibold", g.net > 0 ? "text-emerald-700" : g.net < 0 ? "text-body" : "text-muted")}>{signed(g.net, item.unit)}</span>
                  </p>
                </div>
                <ol className="relative px-4 py-1 sm:px-5">
                  <span className="absolute bottom-3 top-3 w-px bg-line left-[1.9375rem] sm:left-[2.1875rem]" aria-hidden />
                  {g.rows.map((t) => {
                    const k = KIND[t.type] ?? KIND.correction;
                    const n = Number(t.qty_change);
                    return (
                      <li key={t.id} className="relative flex items-start gap-3 py-2.5">
                        <span className={cn("relative z-10 grid size-[1.875rem] shrink-0 place-items-center rounded-full ring-1", k.tile)}>
                          <k.icon className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1 pt-0.5">
                          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
                            <span className="font-semibold text-body">{TXN_LABEL[t.type] ?? t.type}</span>
                            {t.meal_code && <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] font-semibold text-body ring-1 ring-line">{MEAL_SHORT[t.meal_code] ?? t.meal_code}</span>}
                            {t.purchase_id && (
                              <Link href={`/canteen/inventory/purchases/${t.purchase_id}`} className="text-xs font-semibold text-brand-700 hover:underline">
                                Purchase #{t.purchase_id}
                              </Link>
                            )}
                          </p>
                          {t.reason && <p className="text-xs text-body/80">“{t.reason}”</p>}
                          <p className="text-[11px] text-muted">by {t.user ?? "—"}</p>
                        </div>
                        <div className="shrink-0 pt-0.5 text-right">
                          <p className={cn("num font-semibold", k.amount)}>
                            {signed(n)}
                            <span className="ml-1 text-xs font-medium text-muted">{item.unit}</span>
                          </p>
                          <p className="text-[11px] text-muted">
                            balance <span className="num font-semibold text-body">{qty(t.running)}</span>
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))
          )}
          <Pagination {...paged} path={`/canteen/inventory/items/${id}`} noun={["stock movement", "stock movements"]} />
        </Card>

        {/* Purchases and rates */}
        <Card className="h-fit min-w-0 overflow-hidden">
          <CardHeader title="Recent purchases" description="Rates paid and where from" />
          {buys.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <span className="grid size-11 place-items-center rounded-full bg-canvas text-ink-400 ring-1 ring-line">
                <ShoppingBasket className="size-5" />
              </span>
              <p className="mt-2 text-sm font-semibold text-body">Not bought yet</p>
              <p className="text-xs text-muted">Purchases of {item.name} will show here.</p>
            </div>
          ) : (
            <>
              <div className="border-b border-line/80 p-5">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[12px] font-semibold text-muted">Last rate</p>
                    <p className="num text-2xl font-semibold text-ink-900">
                      {money(lastRate, 2)}
                      <span className="ml-1 text-xs font-medium text-muted">/ {item.unit}</span>
                    </p>
                  </div>
                  {change !== null && Math.abs(change) >= 0.5 ? (
                    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ring-1", change > 0 ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-emerald-50 text-emerald-700 ring-emerald-200")}>
                      {change > 0 ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
                      {change > 0 ? "+" : "−"}
                      {Math.abs(change).toFixed(0)}% vs last time
                    </span>
                  ) : change !== null ? (
                    <span className="rounded-full bg-canvas px-2.5 py-1 text-xs font-semibold text-muted ring-1 ring-line">Same as last time</span>
                  ) : null}
                </div>
                {rates.length > 1 && (
                  <>
                    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="mt-3 h-12 w-full overflow-visible" aria-label={`Rate over the last ${rates.length} purchases`}>
                      <polyline points={points} fill="none" className="stroke-brand-500" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    </svg>
                    <p className="mt-1 flex justify-between text-[11px] text-muted">
                      <span>
                        Low <span className="num font-semibold text-body">{money(lo, 2)}</span>
                      </span>
                      <span>last {rates.length} buys</span>
                      <span>
                        High <span className="num font-semibold text-body">{money(hi, 2)}</span>
                      </span>
                    </p>
                  </>
                )}
              </div>
              <ul className="divide-y divide-line/70">
                {buys.map((b) => (
                  <li key={b.id}>
                    <Link href={`/canteen/inventory/purchases/${b.purchase_id}`} className="flex items-center gap-3 px-5 py-2.5 transition hover:bg-canvas/60">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-sm">
                          <span className="truncate font-semibold text-body">{b.supplier ?? "No supplier"}</span>
                          {b.status === "pending" && <span className="shrink-0 rounded-full bg-saffron-50 px-1.5 py-0.5 text-[10px] font-bold text-saffron-800 ring-1 ring-saffron-200">To check</span>}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {formatDate(b.purchase_date, { day: "numeric", month: "short" })} · {qty(b.quantity, item.unit)} × {money(b.rate, 2)}
                        </p>
                      </div>
                      <span className="num shrink-0 text-sm font-semibold text-body">{money(b.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
