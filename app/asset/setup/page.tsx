import type { Metadata } from "next";
import { MapPin } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query } from "@/lib/db";
import { masterLabels, masterOptions } from "@/lib/masters";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { PlaceButton, TypeButton } from "./setup-forms";

export const metadata: Metadata = { title: "Types & places" };

export default async function AssetSetup() {
  await requireRole("asset", "admin");
  const [types, places, categories, cats] = await Promise.all([
    query<{ id: number; name: string; category: string; prefix: string; next_no: number; is_active: number; used: number }>(
      `SELECT t.id, t.name, t.category, t.prefix, t.next_no, t.is_active,
              (SELECT COUNT(*) FROM assets a WHERE a.asset_type_id = t.id) AS used
         FROM asset_types t ORDER BY t.is_active DESC, t.name`
    ),
    query<{ id: number; name: string; code: string; is_active: number; used: number }>(
      "SELECT p.id, p.name, p.code, p.is_active, (SELECT COUNT(*) FROM assets a WHERE a.place_id = p.id) AS used FROM places p ORDER BY p.sort_order, p.name"
    ),
    masterOptions("asset_category"),
    masterLabels("asset_category"),
  ]);
  const catOptions = categories.map((c) => ({ value: c.value, label: c.label }));

  return (
    <>
      <PageHeader
        title="Types & places"
        description="Kinds of assets with their number prefixes, and the shared places assets can be kept in. Categories are edited in Masters."
        crumbs={[{ label: "Assets", href: "/asset" }, { label: "Types & places" }]}
        actions={<TypeButton categories={catOptions} />}
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <CardHeader title="Asset types" description={`${types.length} kinds of asset`} />
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Category</Th>
                <Th>Numbers</Th>
                <Th>Items</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {types.map((t) => (
                <tr key={t.id} className={t.is_active ? "" : "opacity-60"}>
                  <Td className="font-semibold text-ink-900">
                    {t.name} {!t.is_active && <Badge>Switched off</Badge>}
                  </Td>
                  <Td className="text-muted">{cats[t.category] ?? t.category}</Td>
                  <Td>
                    <span className="rounded-lg bg-ink-900 px-2 py-0.5 font-mono text-xs font-semibold text-saffron-300">{t.prefix}-00001</span>
                    {t.next_no > 1 && <span className="ml-2 text-xs text-muted">next {t.prefix}-{String(t.next_no).padStart(5, "0")}</span>}
                  </Td>
                  <Td className="num font-semibold">{t.used}</Td>
                  <Td className="text-right">
                    <TypeButton type={t} categories={catOptions} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader title="Places" description="Rooms are added in Hostel setup" action={<PlaceButton />} />
          <ul className="divide-y divide-line">
            {places.map((p) => (
              <li key={p.id} className={`flex items-center gap-3 px-5 py-3 ${p.is_active ? "" : "opacity-60"}`}>
                <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <MapPin className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink-900">
                    {p.name} {!p.is_active && <Badge>Switched off</Badge>}
                  </p>
                  <p className="text-xs text-muted">
                    {p.code} · {p.used} asset{p.used === 1 ? "" : "s"}
                  </p>
                </div>
                <PlaceButton place={p} />
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
