import type { Metadata } from "next";
import { requirePage } from "@/lib/rbac";
import { query } from "@/lib/db";
import { itemOptions } from "@/lib/inventory";
import { PageHeader } from "@/components/ui/misc";
import { PurchaseForm } from "./purchase-form";

export const metadata: Metadata = { title: "New purchase" };

export default async function NewPurchasePage() {
  await requirePage("inventory", "add");
  const [items, suppliers] = await Promise.all([itemOptions(), query<{ id: number; name: string }>("SELECT id, name FROM suppliers WHERE is_active = 1 ORDER BY name")]);
  return (
    <>
      <PageHeader
        title="New purchase"
        description="Stock goes up as soon as you save. The admin checks purchases afterwards."
        crumbs={[{ label: "Purchases", href: "/canteen/inventory/purchases" }, { label: "New purchase" }]}
      />
      <PurchaseForm items={items} suppliers={suppliers} />
    </>
  );
}
