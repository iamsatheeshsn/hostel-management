import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/lib/rbac";
import { queryOne } from "@/lib/db";
import { money, qty, TXN_LABEL } from "@/lib/inventory";
import { MEAL_SHORT } from "@/lib/meals";
import { cn, formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, StatCard, Table, Td, Th } from "@/components/ui/misc";
import { AdjustButton } from "../../stock-forms";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Item history" };

export default async function ItemLedger({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }) {
  await requirePage("inventory");
  const may = await perms("inventory");
  const id = Number((await params).id);
  const item = await queryOne<{ id: number; name: string; unit: string; category: string; min_stock: number; stock: number }>(
    `SELECT i.id, i.name, i.unit, c.name AS category, i.min_stock, COALESCE((SELECT SUM(qty_change) FROM stock_transactions WHERE item_id = i.id), 0) AS stock
       FROM inventory_items i JOIN item_categories c ON c.id = i.category_id WHERE i.id = ?`,
    [id]
  );
  if (!item) notFound();
  const [paged, month] = await Promise.all([
    paginate<{ id: number; txn_date: string; type: string; qty_change: number; meal_code: string | null; purchase_id: number | null; reason: string | null; user: string | null; running: number }>(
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
  ]);
  const txns = paged.rows;

  return (
    <>
      <PageHeader
        title={item.name}
        description={`${item.category} · minimum ${qty(item.min_stock, item.unit)}`}
        crumbs={[{ label: "Inventory", href: "/canteen/inventory" }, { label: item.name }]}
        actions={may.edit && <AdjustButton item={{ id: item.id, name: item.name, unit: item.unit, stock: Number(item.stock) }} />}
      />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="In stock" value={qty(item.stock)} sub={item.unit} />
        <StatCard label="Bought · 30 days" value={qty(month?.bought ?? 0)} sub={item.unit} accent="sky" />
        <StatCard label="Issued · 30 days" value={qty(month?.used ?? 0)} sub={`${qty((month?.used ?? 0) / 30)} ${item.unit} a day on average`} accent="saffron" />
        <StatCard label="Spent · 30 days" value={money(month?.spend)} />
      </div>
      <Card className="overflow-hidden">
        <CardHeader title="Stock history" description="Every movement in and out of the store, newest first" />
        <Table>
          <thead>
            <tr>
              <Th>Date</Th>
              <Th>What</Th>
              <Th className="text-right">Change</Th>
              <Th className="text-right">Balance</Th>
              <Th>By</Th>
            </tr>
          </thead>
          <tbody>
            {txns.map((t) => (
              <tr key={t.id}>
                <Td className="whitespace-nowrap text-muted">{formatDate(t.txn_date)}</Td>
                <Td>
                  <span className="font-medium text-body">{TXN_LABEL[t.type]}</span>
                  {t.meal_code && <span className="text-muted"> · {MEAL_SHORT[t.meal_code]}</span>}
                  {t.purchase_id && (
                    <Link href={`/canteen/inventory/purchases/${t.purchase_id}`} className="ml-1 text-brand-700 hover:underline">
                      #{t.purchase_id}
                    </Link>
                  )}
                  {t.reason && <span className="block text-xs text-muted">{t.reason}</span>}
                </Td>
                <Td className={cn("text-right font-semibold tabular-nums", t.qty_change > 0 ? "text-brand-700" : "text-rose-600")}>
                  {t.qty_change > 0 ? "+" : ""}
                  {qty(t.qty_change)}
                </Td>
                <Td className="text-right tabular-nums text-muted">{qty(t.running)}</Td>
                <Td className="text-muted">{t.user ?? "—"}</Td>
              </tr>
            ))}
            {txns.length === 0 && (
              <tr>
                <Td className="py-8 text-center text-muted">No stock movements yet.</Td>
              </tr>
            )}
          </tbody>
        </Table>
        <Pagination {...paged} path={`/canteen/inventory/items/${id}`} noun={["stock movement", "stock movements"]} />
      </Card>
    </>
  );
}
