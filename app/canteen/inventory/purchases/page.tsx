import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ChevronLeft, ChevronRight, IndianRupee, Paperclip, PieChart, Receipt, ShieldCheck, Store } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { money } from "@/lib/inventory";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { InventoryHeader } from "../inventory-tabs";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Purchases" };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Awaiting check" },
  { key: "nobill", label: "No bill" },
  { key: "verified", label: "Verified" },
];

const PAY: Record<string, string> = { cash: "Cash", upi: "UPI", bank: "Bank transfer", credit: "On credit" };

/** Colour of the small dot in front of each filter chip. */
const DOT: Record<string, string> = { pending: "bg-amber-500", nobill: "bg-rose-500", verified: "bg-emerald-500" };

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ f?: string; month?: string; page?: string }> }) {
  await requirePage("inventory");
  const may = await perms("inventory");
  const sp = await searchParams;
  const f = FILTERS.some((x) => x.key === sp.f) ? sp.f! : "all";
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : new Date().toISOString().slice(0, 7);
  const where = ["DATE_FORMAT(p.purchase_date, '%Y-%m') = ?"];
  if (f === "pending") where.push("p.status = 'pending'");
  if (f === "verified") where.push("p.status = 'verified'");
  if (f === "nobill") where.push("p.no_bill_reason IS NOT NULL");

  const [paged, summary, byCat, top] = await Promise.all([
    paginate<{
      id: number;
      purchase_date: string;
      supplier: string | null;
      bill_no: string | null;
      payment_mode: string;
      total_amount: number;
      status: string;
      no_bill_reason: string | null;
      items: string;
      n_items: number;
      bills: number;
      created_by: string | null;
    }>(
      `SELECT p.id, p.purchase_date, s.name AS supplier, p.bill_no, p.payment_mode, p.total_amount, p.status, p.no_bill_reason, u.name AS created_by,
              (SELECT GROUP_CONCAT(CONCAT(i.name, ' ', TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM pi.quantity)), ' ', i.unit) ORDER BY pi.id SEPARATOR ', ')
                 FROM purchase_items pi JOIN inventory_items i ON i.id = pi.item_id WHERE pi.purchase_id = p.id) AS items,
              (SELECT COUNT(*) FROM purchase_items pi WHERE pi.purchase_id = p.id) AS n_items,
              (SELECT COUNT(*) FROM purchase_bills b WHERE b.purchase_id = p.id) AS bills
         FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id LEFT JOIN users u ON u.id = p.created_by
        WHERE ${where.join(" AND ")} ORDER BY p.purchase_date DESC, p.id DESC`,
      [month],
      sp.page
    ),
    queryOne<{ total: number; n: number; pending: number | null; verified: number | null; nobill: number | null }>(
      `SELECT COALESCE(SUM(total_amount),0) AS total, COUNT(*) AS n,
              SUM(status = 'pending') AS pending, SUM(status = 'verified') AS verified, SUM(no_bill_reason IS NOT NULL) AS nobill
         FROM purchases WHERE DATE_FORMAT(purchase_date, '%Y-%m') = ?`,
      [month]
    ),
    query<{ name: string; amount: number }>(
      `SELECT c.name, SUM(pi.amount) AS amount FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id
         JOIN inventory_items i ON i.id = pi.item_id JOIN item_categories c ON c.id = i.category_id
        WHERE DATE_FORMAT(p.purchase_date, '%Y-%m') = ? GROUP BY c.id ORDER BY amount DESC`,
      [month]
    ),
    queryOne<{ name: string; amount: number; n: number }>(
      `SELECT COALESCE(s.name, 'Local market') AS name, SUM(p.total_amount) AS amount, COUNT(*) AS n
         FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id
        WHERE DATE_FORMAT(p.purchase_date, '%Y-%m') = ? GROUP BY p.supplier_id, s.name ORDER BY amount DESC LIMIT 1`,
      [month]
    ),
  ]);
  const rows = paged.rows;
  const max = Math.max(1, ...byCat.map((c) => Number(c.amount)));
  const catTotal = byCat.reduce((a, c) => a + Number(c.amount), 0);
  const prev = new Date(`${month}-01T00:00:00`);
  prev.setMonth(prev.getMonth() - 1);
  const next = new Date(`${month}-01T00:00:00`);
  next.setMonth(next.getMonth() + 1);
  const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const link = (o: { f?: string; month?: string }) => `/canteen/inventory/purchases?${new URLSearchParams({ f: o.f ?? f, month: o.month ?? month })}`;
  const atLatest = month >= new Date().toISOString().slice(0, 7);

  const n = Number(summary?.n ?? 0);
  const count: Record<string, number> = {
    all: n,
    pending: Number(summary?.pending ?? 0),
    nobill: Number(summary?.nobill ?? 0),
    verified: Number(summary?.verified ?? 0),
  };
  const monthName = formatDate(`${month}-01`, { month: "long", year: "numeric" });
  const chip = (on: boolean) =>
    cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition", on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body");
  const navBtn = "grid size-8 place-items-center rounded-lg text-muted ring-1 ring-line transition hover:bg-canvas hover:text-body";

  return (
    <>
      <InventoryHeader active="purchases" title="Purchases" description="Everything bought for the canteen, with bills. Admin verifies each purchase." />

      {/* Summary */}
      <div className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold text-muted">Spent in {monthName}</p>
              <p className="num mt-0.5 font-display text-3xl font-semibold text-ink-900">{money(summary?.total)}</p>
              <p className="text-xs text-muted">
                {n} bill{n === 1 ? "" : "s"}
                {n > 0 && <> · about {money(Number(summary?.total ?? 0) / n)} each</>}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Link href={link({ month: ym(prev) })} className={navBtn} aria-label="Previous month">
                <ChevronLeft className="size-4" />
              </Link>
              <span className="min-w-28 text-center text-sm font-semibold text-body">{monthName}</span>
              <Link href={link({ month: ym(next) })} className={cn(navBtn, atLatest && "pointer-events-none opacity-30")} aria-label="Next month" aria-disabled={atLatest}>
                <ChevronRight className="size-4" />
              </Link>
            </div>
          </div>

          {/* Check progress: verified vs awaiting */}
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-canvas ring-1 ring-inset ring-line">
            {count.verified > 0 && <span className="bg-emerald-500" style={{ width: `${(count.verified / Math.max(1, n)) * 100}%` }} />}
            {count.pending > 0 && <span className="bg-amber-400" style={{ width: `${(count.pending / Math.max(1, n)) * 100}%` }} />}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href={link({ f: "verified" })} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 transition hover:brightness-95">
              <span className="size-2 rounded-full bg-emerald-500" />
              {count.verified} verified
            </Link>
            <Link href={link({ f: "pending" })} className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200 transition hover:brightness-95">
              <span className="size-2 rounded-full bg-amber-400" />
              {count.pending} awaiting check
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 border-t border-line/80 pt-4 sm:grid-cols-2">
            <Link href={link({ f: "nobill" })} className="group flex items-center gap-3">
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl ring-1", count.nobill ? "bg-rose-50 text-rose-600 ring-rose-100" : "bg-emerald-50 text-emerald-600 ring-emerald-100")}>
                {count.nobill ? <AlertTriangle className="size-[18px]" /> : <ShieldCheck className="size-[18px]" />}
              </span>
              <div className="min-w-0">
                <p className="num truncate text-lg font-semibold text-ink-900 group-hover:text-brand-700">
                  {count.nobill ? `${count.nobill} without a bill` : "All billed"}
                </p>
                <p className="truncate text-xs text-muted">{count.nobill ? "Reason given for each" : "Every purchase has a bill"}</p>
              </div>
            </Link>
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-saffron-50 text-saffron-700 ring-1 ring-saffron-100">
                <Store className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold text-ink-900">{top ? top.name : "—"}</p>
                <p className="truncate text-xs text-muted">{top ? `Top supplier · ${money(top.amount)} in ${Number(top.n)} bill${Number(top.n) === 1 ? "" : "s"}` : "Top supplier"}</p>
              </div>
            </div>
          </div>
        </Card>

        <Card className="flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line/80 bg-gradient-to-r from-saffron-50/70 via-white to-white px-5 py-3.5">
            <p className="flex items-center gap-2 font-semibold text-ink-900">
              <PieChart className="size-4 text-saffron-600" /> Where the money went
            </p>
            <span className="text-[11px] text-muted">by category</span>
          </div>
          {byCat.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
              <span className="grid size-11 place-items-center rounded-full bg-canvas text-ink-400 ring-1 ring-line">
                <IndianRupee className="size-5" />
              </span>
              <p className="mt-2 text-sm font-semibold text-body">Nothing bought yet</p>
              <p className="text-xs text-muted">No purchases in {formatDate(`${month}-01`, { month: "long" })}.</p>
            </div>
          ) : (
            <div className="flex-1 space-y-3 px-5 py-4">
              {byCat.map((c) => (
                <div key={c.name}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate font-medium text-body">{c.name}</span>
                    <span className="shrink-0 tabular-nums text-muted">
                      {money(c.amount)}
                      <span className="ml-1.5 text-[11px] text-ink-400">{catTotal ? Math.round((Number(c.amount) / catTotal) * 100) : 0}%</span>
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-canvas">
                    <div className="h-full rounded-full bg-gradient-to-r from-saffron-300 to-saffron-500" style={{ width: `${(Number(c.amount) / max) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        {/* Filters */}
        <div className="flex flex-col gap-2 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
            {FILTERS.map((x) => (
              <Link key={x.key} href={link({ f: x.key })} className={chip(f === x.key)}>
                {DOT[x.key] && <span className={cn("size-2 rounded-full", DOT[x.key])} />}
                {x.label} <span className="opacity-60">{count[x.key]}</span>
              </Link>
            ))}
          </div>
          <p className="shrink-0 text-xs font-semibold text-muted">{monthName}</p>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            icon={<Receipt className="size-6" />}
            title="No purchases here"
            description={f === "all" ? `Nothing was bought in ${monthName}.` : `No purchases in ${monthName} match this filter.`}
            action={
              f !== "all" ? (
                <LinkButton href={link({ f: "all" })} variant="secondary">
                  Show all
                </LinkButton>
              ) : (
                may.add && <LinkButton href="/canteen/inventory/purchases/new">New purchase</LinkButton>
              )
            }
          />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((p) => {
              const verified = p.status === "verified";
              const items = Number(p.n_items);
              const bills = Number(p.bills);
              return (
                <li key={p.id}>
                  <Link href={`/canteen/inventory/purchases/${p.id}`} className="group flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3.5 transition hover:bg-canvas/50 sm:px-5">
                    {/* Date + supplier + items */}
                    <div className="flex min-w-[15rem] flex-1 items-center gap-3">
                      <span className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-canvas py-1.5 ring-1 ring-line">
                        <span className="num text-lg font-semibold leading-none text-ink-900">{formatDate(p.purchase_date, { day: "numeric" })}</span>
                        <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-muted">{formatDate(p.purchase_date, { month: "short" })}</span>
                      </span>
                      <div className="min-w-0">
                        <p className="flex items-center gap-2">
                          <span className="truncate font-semibold text-body group-hover:text-brand-700">{p.supplier ?? "Local market"}</span>
                          <span className="shrink-0 text-xs font-medium text-ink-400">#{p.id}</span>
                        </p>
                        <p className="line-clamp-1 text-[13px] text-body/80">{p.items}</p>
                        <p className="truncate text-[11.5px] text-muted">
                          {items} item{items === 1 ? "" : "s"} · {formatDate(p.purchase_date, { weekday: "short" })}
                          {p.created_by && <> · by {p.created_by}</>}
                        </p>
                      </div>
                    </div>

                    {/* Bill, amount, status */}
                    <div className="flex w-full items-center gap-3 pl-[3.75rem] sm:w-auto sm:pl-0">
                      <div className="min-w-0 flex-1 sm:w-40 sm:flex-none">
                        {bills ? (
                          <>
                            <p className="flex items-center gap-1 text-xs font-semibold text-brand-700">
                              <Paperclip className="size-3.5 shrink-0" /> {bills} file{bills === 1 ? "" : "s"}
                            </p>
                            <p className="truncate text-[11.5px] text-muted">{p.bill_no ? `Bill ${p.bill_no}` : "No bill number"}</p>
                          </>
                        ) : (
                          <>
                            <p className="flex items-center gap-1 text-xs font-semibold text-rose-600">
                              <AlertTriangle className="size-3.5 shrink-0" /> No bill
                            </p>
                            <p className="truncate text-[11.5px] text-rose-700/80" title={p.no_bill_reason ?? undefined}>
                              {p.no_bill_reason ?? "No reason given"}
                            </p>
                          </>
                        )}
                      </div>
                      <div className="shrink-0 text-right sm:w-24">
                        <p className="num font-semibold tabular-nums text-ink-900">{money(p.total_amount)}</p>
                        <p className="text-[11px] text-muted">{PAY[p.payment_mode] ?? p.payment_mode}</p>
                      </div>
                      <span
                        className={cn(
                          "inline-flex w-[6.5rem] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset",
                          verified ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-700 ring-amber-200"
                        )}
                      >
                        <span className={cn("size-1.5 rounded-full", verified ? "bg-emerald-500" : "bg-amber-500")} />
                        {verified ? "Verified" : "To check"}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <Pagination {...paged} path="/canteen/inventory/purchases" params={{ f: sp.f, month: sp.month }} noun={["purchase", "purchases"]} />
      </Card>
    </>
  );
}
