import type { Metadata } from "next";
import { ClipboardCheck } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { categories, stockLevels } from "@/lib/inventory";
import { EmptyState } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InventoryHeader } from "../inventory-tabs";
import { CountForm } from "./count-form";

export const metadata: Metadata = { title: "Stock count" };

export default async function StockCountPage() {
  await requirePage("inventory", "edit");
  const [rows, cats] = await Promise.all([stockLevels(), categories(true)]);
  const used = new Set(rows.map((r) => r.category_id));

  return (
    <>
      <InventoryHeader
        active="count"
        title="Stock count"
        description="Count what is physically in the store and enter it here. Items you leave blank are not touched; any difference is saved as a count correction."
      />
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={<ClipboardCheck className="size-6" />} title="No items to count" description="Add items under Items & suppliers first." action={<LinkButton href="/canteen/inventory/items">Manage items</LinkButton>} />
        </Card>
      ) : (
        <CountForm
          items={rows.map((r) => ({ id: r.id, name: r.name, unit: r.unit, categoryId: r.category_id, category: r.category, stock: Number(r.stock) }))}
          categories={cats.filter((c) => used.has(c.id)).map((c) => ({ id: c.id, name: c.name }))}
        />
      )}
    </>
  );
}
