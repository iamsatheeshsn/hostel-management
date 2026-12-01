import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Boxes, PackagePlus, Tags } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { ASSET_STATUS, parseLoc } from "@/lib/assets";
import { masterLabels } from "@/lib/masters";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Location" };

export default async function LocationDetail({ params }: { params: Promise<{ key: string }> }) {
  await requirePage("assets");
  const may = await perms("assets");
  const key = (await params).key;
  const loc = parseLoc(key);
  if (!loc) notFound();

  let title = "In store";
  let sub = "Assets not assigned to any room or place";
  if (loc.roomId) {
    const r = await queryOne<{ room_number: string; block: string; floor: string; capacity: number }>(
      "SELECT r.room_number, b.name AS block, f.name AS floor, r.capacity FROM rooms r JOIN blocks b ON b.id = r.block_id JOIN floors f ON f.id = r.floor_id WHERE r.id = ?",
      [loc.roomId]
    );
    if (!r) notFound();
    title = `Room ${r.room_number}`;
    sub = `${r.block} · ${r.floor} · ${r.capacity}-bed room`;
  } else if (loc.placeId) {
    const p = await queryOne<{ name: string }>("SELECT name FROM places WHERE id = ?", [loc.placeId]);
    if (!p) notFound();
    title = p.name;
    sub = "Shared place";
  }

  const where = loc.roomId ? "a.room_id = ?" : loc.placeId ? "a.place_id = ?" : "a.room_id IS NULL AND a.place_id IS NULL";
  const args = loc.roomId ? [loc.roomId] : loc.placeId ? [loc.placeId] : [];
  const [items, cats] = await Promise.all([
    query<{ id: number; asset_no: string; type_id: number; type: string; category: string; status: string }>(
      `SELECT a.id, a.asset_no, t.id AS type_id, t.name AS type, t.category, a.status FROM assets a JOIN asset_types t ON t.id = a.asset_type_id
        WHERE ${where} AND a.status <> 'disposed' ORDER BY t.name, a.asset_no`,
      args
    ),
    masterLabels("asset_category"),
  ]);
  const byType = new Map<number, typeof items>();
  items.forEach((i) => byType.set(i.type_id, [...(byType.get(i.type_id) ?? []), i]));

  return (
    <>
      <PageHeader
        title={title}
        description={`${sub} · ${items.length} asset${items.length === 1 ? "" : "s"}`}
        crumbs={[{ label: "Locations", href: "/asset/locations" }, { label: title }]}
        actions={
          <>
            {items.length > 0 && (
              <LinkButton href={`/asset/labels?loc=${key}`} variant="secondary">
                <Tags className="size-4" /> Print labels
              </LinkButton>
            )}
            {may.add && (
              <LinkButton href={`/asset/new?loc=${key}`}>
                <PackagePlus className="size-4" /> Add assets here
              </LinkButton>
            )}
          </>
        }
      />
      {items.length === 0 ? (
        <Card>
          <EmptyState icon={<Boxes className="size-6" />} title="Nothing here yet" description="Add assets to this location, or move some here from the register." action={may.add && <LinkButton href={`/asset/new?loc=${key}`}>Add assets here</LinkButton>} />
        </Card>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {[...byType.values()].map((list) => {
            const t = list[0];
            const counts = Object.entries(list.reduce<Record<string, number>>((acc, i) => ((acc[i.status] = (acc[i.status] ?? 0) + 1), acc), {}));
            return (
              <Card key={t.type_id} className="overflow-hidden">
                <div className="flex items-center gap-3 border-b border-line/80 bg-gradient-to-r from-brand-50/80 to-white px-5 py-4">
                  <span className="num grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-700 text-lg font-semibold text-white shadow-md">{list.length}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink-900">{t.type}</p>
                    <p className="text-xs text-muted">{cats[t.category] ?? t.category}</p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1">
                    {counts.map(([s, n]) => (
                      <Badge key={s} tone={ASSET_STATUS[s]?.tone ?? "slate"}>
                        {n} {ASSET_STATUS[s]?.label.toLowerCase() ?? s}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto p-4">
                  {list.map((i) => (
                    <Link
                      key={i.id}
                      href={`/asset/items/${i.id}`}
                      className={`rounded-lg px-2 py-1 font-mono text-[11.5px] font-semibold transition ${i.status === "in_use" || i.status === "in_store" ? "bg-ink-900 text-saffron-300 hover:bg-ink-800" : "bg-rose-50 text-rose-700 ring-1 ring-rose-200"}`}
                      title={ASSET_STATUS[i.status]?.label}
                    >
                      {i.asset_no}
                    </Link>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
