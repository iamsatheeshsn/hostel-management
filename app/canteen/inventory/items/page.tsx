import type { Metadata } from "next";
import Link from "next/link";
import { Phone, Store } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query } from "@/lib/db";
import { categories, money, qty, stockLevels } from "@/lib/inventory";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, Table, Td, Th } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { InventoryHeader } from "../inventory-tabs";
import { ItemButton, SupplierButton } from "./item-forms";
import { masterOptions } from "@/lib/masters";
import { paginateArray } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Items & suppliers" };

export default async function ItemsPage({ searchParams }: { searchParams: Promise<{ items?: string; suppliers?: string }> }) {
  const sp = await searchParams;
  await requirePage("inventory");
  const may = await perms("inventory");
  const [allItems, cats, units, allSuppliers] = await Promise.all([
    stockLevels({ activeOnly: false }),
    categories(true),
    masterOptions("unit"),
    query<{ id: number; name: string; contact_person: string | null; phone: string | null; gstin: string | null; address: string | null; spend: number; purchases: number }>(
      `SELECT s.id, s.name, s.contact_person, s.phone, s.gstin, s.address,
              COALESCE(SUM(p.total_amount), 0) AS spend, COUNT(p.id) AS purchases
         FROM suppliers s LEFT JOIN purchases p ON p.supplier_id = s.id GROUP BY s.id ORDER BY s.name`
    ),
  ]);
  const itemsP = paginateArray(allItems, sp.items, 20);
  const suppliersP = paginateArray(allSuppliers, sp.suppliers, 10);
  const items = itemsP.rows;
  const suppliers = suppliersP.rows;

  return (
    <>
      <InventoryHeader active="items" title="Items & suppliers" description="The list of things the canteen buys, their units and minimum levels, and the shops it buys from." />
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader title="Items" description={`${items.filter((i) => i.is_active).length} active items`} action={may.add && <ItemButton categories={cats} units={units} />} />
          {items.length === 0 ? (
            <EmptyState title="No items yet" description="Add the vegetables, fish, rice and other things the canteen buys." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Item</Th>
                  <Th>Unit</Th>
                  <Th className="text-right">Minimum</Th>
                  <Th className="text-right">In stock</Th>
                  <Th className="text-right" />
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id} className={i.is_active ? "" : "opacity-50"}>
                    <Td>
                      <Link href={`/canteen/inventory/items/${i.id}`} className="font-semibold text-body hover:text-brand-700">
                        {i.name}
                      </Link>
                      <span className="ml-2 inline-flex gap-1">
                        {i.perishable ? <Badge tone="sky">Perishable</Badge> : null}
                        {!i.is_active && <Badge>Inactive</Badge>}
                      </span>
                      <span className="block text-xs text-muted">{i.category}</span>
                    </Td>
                    <Td className="text-muted">{i.unit}</Td>
                    <Td className="text-right tabular-nums text-muted">{qty(i.min_stock)}</Td>
                    <Td className="text-right font-semibold tabular-nums">{qty(i.stock)}</Td>
                    <Td className="text-right">
                      {may.edit && <ItemButton item={i} categories={cats} units={units} />}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          <Pagination {...itemsP} path="/canteen/inventory/items" params={sp} pageKey="items" noun={["item", "items"]} />
        </Card>

        <Card className="h-fit overflow-hidden">
          <CardHeader title="Suppliers" description="Shops and vendors" action={may.add && <SupplierButton />} />
          {suppliers.length === 0 ? (
            <EmptyState icon={<Store className="size-6" />} title="No suppliers yet" />
          ) : (
            <ul className="divide-y divide-line">
              {suppliers.map((s) => (
                <li key={s.id} className="flex items-start gap-3 px-5 py-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-canvas text-ink-400">
                    <Store className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-body">{s.name}</p>
                    <p className="text-xs text-muted">
                      {s.contact_person ?? "—"}
                      {s.phone && (
                        <a href={`tel:${s.phone}`} className="ml-2 inline-flex items-center gap-1 hover:text-body">
                          <Phone className="size-3" /> {s.phone}
                        </a>
                      )}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {s.purchases} purchase{s.purchases === 1 ? "" : "s"} · {money(s.spend)}
                      {s.gstin ? ` · GST ${s.gstin}` : ""}
                    </p>
                  </div>
                  {may.edit && <SupplierButton supplier={s} />}
                </li>
              ))}
            </ul>
          )}
          <Pagination {...suppliersP} path="/canteen/inventory/items" params={sp} pageKey="suppliers" noun={["supplier", "suppliers"]} />
        </Card>
      </div>
    </>
  );
}
