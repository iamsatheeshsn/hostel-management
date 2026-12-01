import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Boxes, ChefHat, Hammer, MapPin, PackageCheck, PackagePlus, Tags, TriangleAlert, Warehouse } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { ASSET_STATUS, LOCATION_SQL, locKey } from "@/lib/assets";
import { masterLabels } from "@/lib/masters";
import { formatDate, pct } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, Progress, StatCard } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Asset Desk" };

export default async function AssetDashboard() {
  const { session } = await requirePage("assets");
  const may = await perms("assets");
  const [totals, byCategory, places, topRooms, recent, cats] = await Promise.all([
    queryOne<{ total: number; in_use: number; in_store: number; repair: number; damaged: number; types: number; locations: number; rooms: number }>(
      `SELECT COUNT(*) AS total, SUM(status = 'in_use') AS in_use, SUM(status = 'in_store') AS in_store, SUM(status = 'repair') AS repair,
              SUM(status = 'damaged') AS damaged, COUNT(DISTINCT asset_type_id) AS types,
              COUNT(DISTINCT COALESCE(CONCAT('r', room_id), CONCAT('p', place_id))) AS locations, COUNT(DISTINCT room_id) AS rooms
         FROM assets WHERE status <> 'disposed'`
    ),
    query<{ category: string; n: number }>(
      "SELECT t.category, COUNT(*) AS n FROM assets a JOIN asset_types t ON t.id = a.asset_type_id WHERE a.status <> 'disposed' GROUP BY t.category ORDER BY n DESC"
    ),
    query<{ id: number; name: string; n: number; types: number }>(
      `SELECT pl.id, pl.name, COUNT(a.id) AS n, COUNT(DISTINCT a.asset_type_id) AS types FROM places pl
         LEFT JOIN assets a ON a.place_id = pl.id AND a.status <> 'disposed' WHERE pl.is_active = 1 GROUP BY pl.id ORDER BY pl.sort_order`
    ),
    query<{ id: number; room_number: string; block: string; n: number }>(
      `SELECT r.id, r.room_number, b.name AS block, COUNT(a.id) AS n FROM assets a JOIN rooms r ON r.id = a.room_id JOIN blocks b ON b.id = r.block_id
        WHERE a.status <> 'disposed' GROUP BY r.id ORDER BY n DESC, r.room_number LIMIT 6`
    ),
    query<{ id: number; asset_id: number; asset_no: string; type: string; action: string; to_status: string | null; location: string | null; moved_at: string; by: string | null }>(
      `SELECT m.id, a.id AS asset_id, a.asset_no, t.name AS type, m.action, m.to_status, ${LOCATION_SQL} AS location, m.moved_at, u.name AS \`by\`
         FROM asset_moves m JOIN assets a ON a.id = m.asset_id JOIN asset_types t ON t.id = a.asset_type_id
         LEFT JOIN rooms r ON r.id = m.to_room_id LEFT JOIN blocks b ON b.id = r.block_id LEFT JOIN places pl ON pl.id = m.to_place_id
         LEFT JOIN users u ON u.id = m.moved_by
        ORDER BY m.id DESC LIMIT 8`
    ),
    masterLabels("asset_category"),
  ]);
  const t = totals!;
  const total = Number(t.total ?? 0);
  const maxCat = Math.max(1, ...byCategory.map((c) => Number(c.n)));

  return (
    <div className="space-y-6">
      <section className="hero-mesh isolate relative animate-fade-up overflow-clip rounded-[28px] px-6 py-7 text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50 sm:px-8 sm:py-9">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <Boxes className="pointer-events-none absolute -bottom-10 -right-6 -z-10 size-56 text-white/[0.07]" strokeWidth={1} aria-hidden />
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-sm text-white/70">Hello, {session.name.split(" ")[0]}</p>
            <h1 className="mt-2 max-w-2xl font-display text-3xl font-medium leading-tight tracking-tight sm:text-[40px]">
              <span className="num text-saffron-300">{total}</span> assets across <span className="underline decoration-saffron-400 decoration-4 underline-offset-[10px]">{t.locations ?? 0} locations</span>
            </h1>
            <p className="mt-2 text-sm text-white/70">
              {t.types ?? 0} kinds of assets · {t.rooms ?? 0} rooms furnished · every item has its own number
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <LinkButton href="/asset/items" variant="secondary" className="border-transparent">
              <Boxes className="size-4" /> Asset register
            </LinkButton>
            {may.add && (
              <LinkButton href="/asset/new" className="bg-saffron-400 text-ink-900 hover:bg-saffron-300">
                <PackagePlus className="size-4" /> Add assets
              </LinkButton>
            )}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="In use" value={t.in_use ?? 0} sub={`${pct(Number(t.in_use ?? 0), total)}% of all assets`} icon={<PackageCheck />} accent="emerald" />
        <StatCard label="In store" value={t.in_store ?? 0} sub="Ready to assign" icon={<Warehouse />} accent="sky" />
        <StatCard label="Under repair" value={t.repair ?? 0} sub="Away for fixing" icon={<Hammer />} accent="amber" />
        <StatCard label="Damaged" value={t.damaged ?? 0} sub="Needs a decision" icon={<TriangleAlert />} accent="rose" />
      </section>

      {total === 0 ? (
        <Card>
          <EmptyState
            icon={<Boxes className="size-6" />}
            title="No assets yet"
            description="Add your first assets, for example 120 plates for the kitchen or a chair for every room."
            action={may.add && <LinkButton href="/asset/new">Add assets</LinkButton>}
          />
        </Card>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-3">
          <Card>
            <CardHeader title="Places" description="Kitchen, dining hall and other shared spaces" action={<LinkButton href="/asset/locations" variant="ghost" size="sm">All <ArrowRight className="size-3.5" /></LinkButton>} />
            <ul className="divide-y divide-line">
              {places.map((p, i) => (
                <li key={p.id}>
                  <Link href={`/asset/locations/${locKey(null, p.id)}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-canvas/60">
                    <span className={`grid size-10 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-md ${["from-amber-300 to-orange-500", "from-sky-400 to-blue-600", "from-violet-400 to-fuchsia-600", "from-teal-400 to-emerald-600"][i % 4]}`}>
                      {i === 0 ? <ChefHat className="size-5" /> : <MapPin className="size-5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink-900">{p.name}</span>
                      <span className="block text-xs text-muted">{p.types} kind{p.types === 1 ? "" : "s"} of asset</span>
                    </span>
                    <span className="num text-xl font-semibold text-ink-900">{p.n}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title="By category" description="Assets that are not disposed" />
            <ul className="space-y-4 p-5">
              {byCategory.map((c) => (
                <li key={c.category}>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <span className="font-semibold text-body">{cats[c.category] ?? c.category}</span>
                    <span className="num font-semibold text-ink-900">{c.n}</span>
                  </div>
                  <Progress value={(Number(c.n) / maxCat) * 100} />
                </li>
              ))}
            </ul>
            {topRooms.length > 0 && (
              <div className="border-t border-line px-5 py-4">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">Rooms with most assets</p>
                <div className="flex flex-wrap gap-2">
                  {topRooms.map((r) => (
                    <Link key={r.id} href={`/asset/locations/${locKey(r.id, null)}`} className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800 ring-1 ring-brand-100 hover:bg-brand-100">
                      {r.room_number} · {r.n}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Recent activity" description="Assets added, moved or changed" action={<LinkButton href="/asset/labels" variant="ghost" size="sm"><Tags className="size-3.5" /> Labels</LinkButton>} />
            <ul className="divide-y divide-line">
              {recent.map((m) => (
                <li key={m.id}>
                  <Link href={`/asset/items/${m.asset_id}`} className="flex items-start gap-3 px-5 py-3 transition hover:bg-canvas/60">
                    <span className="mt-0.5 rounded-lg bg-ink-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-saffron-300">{m.asset_no}</span>
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="block font-medium text-body">
                        {m.type} {m.action === "added" ? "added" : m.action === "moved" ? "moved" : "marked"}{" "}
                        {m.action === "status" ? <Badge tone={ASSET_STATUS[m.to_status ?? ""]?.tone ?? "slate"}>{ASSET_STATUS[m.to_status ?? ""]?.label ?? m.to_status}</Badge> : <>to {m.location ?? "the store"}</>}
                      </span>
                      <span className="block text-xs text-muted">
                        {formatDate(m.moved_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                        {m.by ? ` · ${m.by}` : ""}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}
