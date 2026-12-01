import type { Metadata } from "next";
import Link from "next/link";
import { Paperclip, Receipt } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { money } from "@/lib/inventory";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { EmptyState, Table, Td, Th } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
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

  const [paged, summary, byCat] = await Promise.all([
    paginate<{ id: number; purchase_date: string; supplier: string | null; bill_no: string | null; payment_mode: string; total_amount: number; status: string; no_bill_reason: string | null; items: string; bills: number; created_by: string | null }>(
      `SELECT p.id, p.purchase_date, s.name AS supplier, p.bill_no, p.payment_mode, p.total_amount, p.status, p.no_bill_reason, u.name AS created_by,
              (SELECT GROUP_CONCAT(CONCAT(i.name, ' ', TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM pi.quantity)), ' ', i.unit) ORDER BY pi.id SEPARATOR ', ')
                 FROM purchase_items pi JOIN inventory_items i ON i.id = pi.item_id WHERE pi.purchase_id = p.id) AS items,
              (SELECT COUNT(*) FROM purchase_bills b WHERE b.purchase_id = p.id) AS bills
         FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id LEFT JOIN users u ON u.id = p.created_by
        WHERE ${where.join(" AND ")} ORDER BY p.purchase_date DESC, p.id DESC`,
      [month],
      sp.page
    ),
    queryOne<{ total: number; n: number }>("SELECT COALESCE(SUM(total_amount),0) AS total, COUNT(*) AS n FROM purchases WHERE DATE_FORMAT(purchase_date, '%Y-%m') = ?", [month]),
    query<{ name: string; amount: number }>(
      `SELECT c.name, SUM(pi.amount) AS amount FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id
         JOIN inventory_items i ON i.id = pi.item_id JOIN item_categories c ON c.id = i.category_id
        WHERE DATE_FORMAT(p.purchase_date, '%Y-%m') = ? GROUP BY c.id ORDER BY amount DESC`,
      [month]
    ),
  ]);
  const rows = paged.rows;
  const max = Math.max(1, ...byCat.map((c) => Number(c.amount)));
  const prev = new Date(`${month}-01T00:00:00`);
  prev.setMonth(prev.getMonth() - 1);
  const next = new Date(`${month}-01T00:00:00`);
  next.setMonth(next.getMonth() + 1);
  const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const link = (o: { f?: string; month?: string }) => `/canteen/inventory/purchases?${new URLSearchParams({ f: o.f ?? f, month: o.month ?? month })}`;

  return (
    <>
      <InventoryHeader active="purchases" title="Purchases" description="Everything bought for the canteen, with bills. Admin verifies each purchase." />

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-canvas p-1">
              {FILTERS.map((x) => (
                <Link key={x.key} href={link({ f: x.key })} className={cn("whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[13px] font-semibold", f === x.key ? "bg-white text-body shadow-card" : "text-muted hover:text-body")}>
                  {x.label}
                </Link>
              ))}
            </div>
            <div className="flex items-center gap-1 text-sm font-semibold">
              <Link href={link({ month: ym(prev) })} className="rounded-lg px-2 py-1 text-muted hover:bg-canvas">
                ‹
              </Link>
              <span className="min-w-28 text-center">{formatDate(`${month}-01`, { month: "long", year: "numeric" })}</span>
              <Link href={link({ month: ym(next) })} className={cn("rounded-lg px-2 py-1 text-muted hover:bg-canvas", month >= new Date().toISOString().slice(0, 7) && "pointer-events-none opacity-30")}>
                ›
              </Link>
            </div>
          </div>
          {rows.length === 0 ? (
            <EmptyState icon={<Receipt className="size-6" />} title="No purchases here" action={may.add && <LinkButton href="/canteen/inventory/purchases/new">New purchase</LinkButton>} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Items</Th>
                  <Th className="text-right">Amount</Th>
                  <Th>Bill</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className="group hover:bg-canvas/60">
                    <Td className="whitespace-nowrap">
                      <Link href={`/canteen/inventory/purchases/${p.id}`} className="font-semibold text-body group-hover:text-brand-700">
                        {formatDate(p.purchase_date, { day: "numeric", month: "short" })}
                      </Link>
                      <span className="block text-xs text-muted">#{p.id} · {p.supplier ?? "Local market"}</span>
                    </Td>
                    <Td>
                      <Link href={`/canteen/inventory/purchases/${p.id}`} className="line-clamp-2 max-w-md text-sm text-body">
                        {p.items}
                      </Link>
                    </Td>
                    <Td className="whitespace-nowrap text-right font-semibold tabular-nums">{money(p.total_amount)}</Td>
                    <Td>
                      {p.bills ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                          <Paperclip className="size-3.5" /> {p.bills}
                        </span>
                      ) : (
                        <Badge tone="rose">No bill</Badge>
                      )}
                    </Td>
                    <Td>
                      <Badge tone={p.status === "verified" ? "green" : "amber"} dot>
                        {p.status === "verified" ? "Verified" : "To check"}
                      </Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          <Pagination {...paged} path="/canteen/inventory/purchases" params={{ f: sp.f, month: sp.month }} noun={["purchase", "purchases"]} />
        </Card>

        <Card className="h-fit p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">Spent in {formatDate(`${month}-01`, { month: "long" })}</p>
          <p className="num mt-2 text-4xl font-semibold text-ink-900">{money(summary?.total)}</p>
          <p className="text-sm text-muted">{summary?.n ?? 0} purchases</p>
          <div className="mt-6 space-y-3">
            {byCat.map((c) => (
              <div key={c.name}>
                <div className="flex justify-between text-sm">
                  <span className="font-medium text-body">{c.name}</span>
                  <span className="tabular-nums text-muted">{money(c.amount)}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-canvas">
                  <div className="h-full rounded-full bg-saffron-400" style={{ width: `${(Number(c.amount) / max) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
