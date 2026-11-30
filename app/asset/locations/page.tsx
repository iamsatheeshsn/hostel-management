import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, ChefHat, MapPin, Warehouse } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { locKey } from "@/lib/assets";
import { cn } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Locations" };

const PLACE_TONES = ["from-amber-300 to-orange-500", "from-sky-400 to-blue-600", "from-violet-400 to-fuchsia-600", "from-teal-400 to-emerald-600", "from-rose-400 to-pink-600"];

export default async function LocationsPage() {
  await requireRole("asset", "admin");
  const [places, rooms, store] = await Promise.all([
    query<{ id: number; name: string; n: number; types: number }>(
      `SELECT pl.id, pl.name, COUNT(a.id) AS n, COUNT(DISTINCT a.asset_type_id) AS types FROM places pl
         LEFT JOIN assets a ON a.place_id = pl.id AND a.status <> 'disposed' WHERE pl.is_active = 1 GROUP BY pl.id ORDER BY pl.sort_order, pl.name`
    ),
    query<{ id: number; room_number: string; block: string; floor: string; n: number; damaged: number }>(
      `SELECT r.id, r.room_number, b.name AS block, f.name AS floor, COUNT(a.id) AS n, SUM(a.status IN ('damaged','repair')) AS damaged
         FROM rooms r JOIN blocks b ON b.id = r.block_id JOIN floors f ON f.id = r.floor_id
         LEFT JOIN assets a ON a.room_id = r.id AND a.status <> 'disposed'
        WHERE b.is_active = 1 GROUP BY r.id ORDER BY b.code, f.level, r.room_number`
    ),
    queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM assets WHERE room_id IS NULL AND place_id IS NULL AND status <> 'disposed'"),
  ]);
  const groups = new Map<string, typeof rooms>();
  rooms.forEach((r) => {
    const k = `${r.block} · ${r.floor}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  });

  return (
    <>
      <PageHeader title="Locations" description="Where every asset is: shared places like the kitchen, and each student room." crumbs={[{ label: "Assets", href: "/asset" }, { label: "Locations" }]} />
      <div className="space-y-6">
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
          {places.map((p, i) => (
            <Link key={p.id} href={`/asset/locations/${locKey(null, p.id)}`} className="group">
              <Card className="flex items-center gap-4 p-5 transition group-hover:-translate-y-0.5 group-hover:shadow-pop">
                <span className={cn("grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg", PLACE_TONES[i % PLACE_TONES.length])}>
                  {i === 0 ? <ChefHat className="size-7" /> : <MapPin className="size-7" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-lg font-semibold text-ink-900">{p.name}</p>
                  <p className="text-xs text-muted">
                    {p.types} kind{p.types === 1 ? "" : "s"} of asset
                  </p>
                </div>
                <p className="num text-3xl font-semibold text-ink-900">{p.n}</p>
              </Card>
            </Link>
          ))}
          <Link href="/asset/locations/store" className="group">
            <Card className="flex items-center gap-4 p-5 transition group-hover:-translate-y-0.5 group-hover:shadow-pop">
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-stone-400 to-stone-600 text-white shadow-lg">
                <Warehouse className="size-7" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-semibold text-ink-900">In store</p>
                <p className="text-xs text-muted">Not assigned anywhere yet</p>
              </div>
              <p className="num text-3xl font-semibold text-ink-900">{store?.n ?? 0}</p>
            </Card>
          </Link>
        </section>

        {[...groups.entries()].map(([label, list]) => (
          <Card key={label} className="overflow-hidden">
            <CardHeader title={label} description={`${list.length} rooms · ${list.reduce((s, r) => s + Number(r.n), 0)} assets`} />
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
              {list.map((r) => (
                <Link
                  key={r.id}
                  href={`/asset/locations/${locKey(r.id, null)}`}
                  className={cn(
                    "relative overflow-clip rounded-2xl border p-3.5 transition hover:-translate-y-0.5 hover:shadow-pop",
                    Number(r.n) === 0 ? "border-dashed border-line-strong bg-white" : "border-line bg-gradient-to-br from-brand-50 to-white"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-semibold text-ink-900">
                      <BedDouble className="size-4 text-brand-600" /> {r.room_number}
                    </span>
                    {Number(r.damaged) > 0 && <span className="size-2 rounded-full bg-rose-500" title={`${r.damaged} damaged or under repair`} />}
                  </div>
                  <p className="mt-2 text-xs text-muted">{Number(r.n) === 0 ? "No assets yet" : `${r.n} asset${Number(r.n) === 1 ? "" : "s"}`}</p>
                </Link>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
