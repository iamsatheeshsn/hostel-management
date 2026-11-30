import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { locationOptions } from "@/lib/assets";
import { masterOptions } from "@/lib/masters";
import { PageHeader } from "@/components/ui/misc";
import { AddAssetsForm } from "./add-form";

export const metadata: Metadata = { title: "Add assets" };

export default async function AddAssetsPage({ searchParams }: { searchParams: Promise<{ loc?: string; type?: string }> }) {
  await requireRole("asset", "admin");
  const sp = await searchParams;
  const [types, categories, locations] = await Promise.all([
    query<{ id: number; name: string; prefix: string; next_no: number; category: string }>("SELECT id, name, prefix, next_no, category FROM asset_types WHERE is_active = 1 ORDER BY name"),
    masterOptions("asset_category"),
    locationOptions(),
  ]);
  return (
    <>
      <PageHeader
        title="Add assets"
        description="Add one item or many at once. Each gets its own number, e.g. 120 plates become PLT-00001 to PLT-00120."
        crumbs={[{ label: "Assets", href: "/asset" }, { label: "Add assets" }]}
      />
      <AddAssetsForm types={types} categories={categories.map((c) => ({ value: c.value, label: c.label }))} locations={locations} defaultLoc={sp.loc} />
    </>
  );
}
