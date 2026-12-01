import type { Metadata } from "next";
import Link from "next/link";
import {
  Archive,
  ArrowRight,
  BedDouble,
  Boxes,
  ChefHat,
  CircleCheck,
  Hammer,
  MapPin,
  MessageSquareWarning,
  PackageCheck,
  PackagePlus,
  Settings2,
  Tags,
  TriangleAlert,
  Warehouse,
} from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { ASSET_STATUS, LOCATION_SQL, locKey } from "@/lib/assets";
import { COMPLAINT_STATUS, type ComplaintStatus } from "@/lib/complaints";
import { masterLabels } from "@/lib/masters";
import { money } from "@/lib/inventory";
import { cn, formatDate, pct } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { perms } from "@/lib/rbac";
import { AssetTag, AttentionChip, ConditionBar, STATUS_DOT, categoryIcon, typeIcon } from "./dashboard-ui";

export const metadata: Metadata = { title: "Asset Desk" };

const PLACE_TONES = ["from-amber-300 to-orange-500", "from-sky-400 to-blue-600", "from-violet-400 to-fuchsia-600", "from-teal-400 to-emerald-600"];

export default async function AssetDashboard() {
  const { session } = await requirePage("assets");
  const may = await perms("assets");
  const [totals, byType, places, topRooms, attention, complaints, recent, cats] = await Promise.all([
    queryOne<{
      total: number;
      in_use: number;
      in_store: number;
      repair: number;
      damaged: number;
      types: number;
      locations: number;
      rooms: number;
      value: number | null;
      no_cost: number;
      disposed: number;
    }>(
      `SELECT COUNT(*) AS total, SUM(status = 'in_use') AS in_use, SUM(status = 'in_store') AS in_store, SUM(status = 'repair') AS repair,
              SUM(status = 'damaged') AS damaged, COUNT(DISTINCT asset_type_id) AS types,
              COUNT(DISTINCT COALESCE(CONCAT('r', room_id), CONCAT('p', place_id))) AS locations, COUNT(DISTINCT room_id) AS rooms,
              SUM(cost) AS value, SUM(cost IS NULL) AS no_cost,
              (SELECT COUNT(*) FROM assets WHERE status = 'disposed') AS disposed
         FROM assets WHERE status <> 'disposed'`
    ),
    query<{ id: number; name: string; category: string; n: number; bad: number }>(
      `SELECT t.id, t.name, t.category, COUNT(*) AS n, SUM(a.status IN ('damaged','repair')) AS bad
         FROM assets a JOIN asset_types t ON t.id = a.asset_type_id
        WHERE a.status <> 'disposed' GROUP BY t.id, t.name, t.category ORDER BY n DESC, t.name`
    ),
    query<{ id: number; name: string; n: number; types: number; bad: number }>(
      `SELECT pl.id, pl.name, COUNT(a.id) AS n, COUNT(DISTINCT a.asset_type_id) AS types, SUM(a.status IN ('damaged','repair')) AS bad FROM places pl
         LEFT JOIN assets a ON a.place_id = pl.id AND a.status <> 'disposed' WHERE pl.is_active = 1 GROUP BY pl.id ORDER BY pl.sort_order`
    ),
    query<{ id: number; room_number: string; block: string; n: number }>(
      `SELECT r.id, r.room_number, b.name AS block, COUNT(a.id) AS n FROM assets a JOIN rooms r ON r.id = a.room_id JOIN blocks b ON b.id = r.block_id
        WHERE a.status <> 'disposed' GROUP BY r.id ORDER BY n DESC, r.room_number LIMIT 6`
    ),
    // Rooms / places (or the store) holding damaged or under-repair items
    query<{ room_id: number | null; place_id: number | null; location: string | null; block: string | null; damaged: number; repair: number }>(
      `SELECT a.room_id, a.place_id, ${LOCATION_SQL} AS location, b.name AS block,
              SUM(a.status = 'damaged') AS damaged, SUM(a.status = 'repair') AS repair
         FROM assets a LEFT JOIN rooms r ON r.id = a.room_id LEFT JOIN blocks b ON b.id = r.block_id LEFT JOIN places pl ON pl.id = a.place_id
        WHERE a.status IN ('damaged','repair')
        GROUP BY a.room_id, a.place_id, r.id, r.room_number, b.name, pl.name
        ORDER BY COUNT(*) DESC, location LIMIT 6`
    ),
    // Open student complaints that name a particular asset
    query<{ id: number; ticket_no: string; title: string; status: string; created_at: string; asset_id: number; asset_no: string; asset_status: string; location: string | null }>(
      `SELECT c.id, c.ticket_no, c.title, c.status, c.created_at, a.id AS asset_id, a.asset_no, a.status AS asset_status, ${LOCATION_SQL} AS location
         FROM complaints c JOIN assets a ON a.id = c.asset_id
         LEFT JOIN rooms r ON r.id = a.room_id LEFT JOIN blocks b ON b.id = r.block_id LEFT JOIN places pl ON pl.id = a.place_id
        WHERE c.status IN ('submitted','in_review','assigned','in_progress')
        ORDER BY c.id DESC LIMIT 5`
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
  const counts: Record<string, number> = {
    in_use: Number(t.in_use ?? 0),
    in_store: Number(t.in_store ?? 0),
    repair: Number(t.repair ?? 0),
    damaged: Number(t.damaged ?? 0),
  };
  const disposed = Number(t.disposed ?? 0);
  const needFix = counts.repair + counts.damaged;
  const value = Number(t.value ?? 0);
  const noCost = Number(t.no_cost ?? 0);

  // Categories, summed from the per-type counts
  const byCategory = new Map<string, number>();
  byType.forEach((r) => byCategory.set(r.category, (byCategory.get(r.category) ?? 0) + Number(r.n)));
  const maxType = Math.max(1, ...byType.map((r) => Number(r.n)));
  const topTypes = byType.slice(0, 8);

  const figures = [
    { key: "in_use", label: "In use", value: counts.in_use, icon: PackageCheck, cls: "text-emerald-300" },
    { key: "in_store", label: "In store", value: counts.in_store, icon: Warehouse, cls: "text-sky-300" },
    { key: "repair", label: "Under repair", value: counts.repair, icon: Hammer, cls: "text-amber-300" },
    { key: "damaged", label: "Damaged", value: counts.damaged, icon: TriangleAlert, cls: "text-rose-300" },
    { key: "disposed", label: "Disposed", value: disposed, icon: Archive, cls: "text-white/60" },
  ];

  const actions = [
    { href: "/asset/items", label: "Asset register", hint: "Search, filter and move", icon: Boxes, tone: "bg-brand-50 text-brand-700 ring-brand-100", show: true },
    { href: "/asset/locations", label: "Locations", hint: "Rooms and shared places", icon: MapPin, tone: "bg-sky-50 text-sky-700 ring-sky-100", show: true },
    { href: "/asset/labels", label: "Print labels", hint: "QR tags for each item", icon: Tags, tone: "bg-saffron-50 text-saffron-700 ring-saffron-100", show: true },
    { href: "/asset/setup", label: "Types & places", hint: "Kinds of asset, places", icon: Settings2, tone: "bg-violet-50 text-violet-700 ring-violet-100", show: may.edit },
  ].filter((a) => a.show);

  return (
    <div className="space-y-6">
      {/* Overview */}
      <section className="hero-mesh isolate relative animate-fade-up overflow-clip rounded-[28px] p-5 text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50 sm:p-7">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <Boxes className="pointer-events-none absolute -bottom-10 -right-6 -z-10 size-56 text-white/[0.06]" strokeWidth={1} aria-hidden />
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <span className="rounded-full bg-white/10 px-3 py-1 text-[12px] font-semibold text-white/80 ring-1 ring-white/15">Hello, {session.name.split(" ")[0]}</span>
            <h1 className="mt-3 max-w-2xl font-display text-3xl font-medium leading-tight tracking-tight sm:text-[38px]">
              <span className="num text-saffron-300">{total}</span> assets across <span className="underline decoration-saffron-400 decoration-4 underline-offset-[10px]">{t.locations ?? 0} locations</span>
            </h1>
            <p className="mt-2 text-sm text-white/70">
              {t.types ?? 0} kinds of assets · {t.rooms ?? 0} rooms furnished · every item has its own number
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <LinkButton href="/asset/items" variant="secondary" className="border-white/15 bg-white/10 text-white hover:bg-white/15">
              <Boxes className="size-4" /> Asset register
            </LinkButton>
            {may.add && (
              <LinkButton href="/asset/new" className="bg-saffron-400 text-ink-900 shadow-lg shadow-black/20 hover:bg-saffron-300">
                <PackagePlus className="size-4" /> Add assets
              </LinkButton>
            )}
          </div>
        </div>

        <div className="mt-6 rounded-[22px] bg-black/15 p-4 ring-1 ring-white/10 sm:p-5">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {figures.map((f) => (
              <Link
                key={f.key}
                href={`/asset/items?status=${f.key}`}
                className="min-w-0 rounded-2xl bg-white/[0.07] px-3 py-2 ring-1 ring-white/10 transition hover:bg-white/[0.12] hover:ring-white/25"
              >
                <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-white/60">
                  <f.icon className={cn("size-3.5 shrink-0", f.cls)} />
                  <span className="truncate">{f.label}</span>
                </p>
                <p className="num text-xl font-semibold leading-tight">{f.value}</p>
              </Link>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs font-semibold text-white/65">
            <span>
              <span className="num text-base text-saffron-300">{pct(counts.in_use, total)}%</span> in use
              {needFix > 0 && <span className="text-rose-200"> · {needFix} need fixing</span>}
            </span>
            {value > 0 && (
              <span className="inline-flex items-center gap-1">
                <span className="num text-white">{money(value)}</span> on record
                {noCost > 0 && <span className="font-medium text-white/50"> · {noCost} without a cost</span>}
              </span>
            )}
          </div>
          <ConditionBar counts={counts} dark className="mt-2" />
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] font-semibold text-white/65">
            {(["in_use", "in_store", "repair", "damaged"] as const).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className={cn("size-2 rounded-full", STATUS_DOT[k])} />
                {ASSET_STATUS[k].label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Quick actions */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {actions.map((a) => (
          <Link key={a.href} href={a.href} className="group">
            <Card className="flex h-full items-center gap-3 p-4 transition group-hover:-translate-y-0.5 group-hover:shadow-pop">
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl ring-1", a.tone)}>
                <a.icon className="size-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink-900 group-hover:text-brand-700">{a.label}</span>
                <span className="block truncate text-xs text-muted">{a.hint}</span>
              </span>
              <ArrowRight className="hidden size-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-brand-700 sm:block" />
            </Card>
          </Link>
        ))}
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
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-6">
            {/* Needs attention */}
            <Card className="overflow-hidden">
              <div className="flex items-start justify-between gap-3 border-b border-line/80 bg-gradient-to-r from-rose-50/70 via-white to-white px-5 py-4">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-[15px] font-semibold text-ink-900">
                    <TriangleAlert className="size-4 text-rose-500" /> Needs attention
                  </p>
                  <p className="mt-0.5 text-[13px] text-muted">Damaged or under-repair items, and open complaints about an item</p>
                </div>
                {needFix > 0 && (
                  <LinkButton href="/asset/items?status=damaged" variant="ghost" size="sm">
                    Damaged <ArrowRight className="size-3.5" />
                  </LinkButton>
                )}
              </div>
              {attention.length === 0 && complaints.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-8 text-center">
                  <span className="grid size-11 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                    <CircleCheck className="size-5" />
                  </span>
                  <p className="mt-2 text-sm font-semibold text-body">Everything is in working order</p>
                  <p className="text-xs text-muted">No damaged items and no open complaints about assets.</p>
                </div>
              ) : (
                <>
                  {attention.length > 0 && (
                    <ul className="divide-y divide-line/70">
                      {attention.map((l) => {
                        const Icon = l.room_id ? BedDouble : l.place_id ? MapPin : Warehouse;
                        return (
                          <li key={locKey(l.room_id, l.place_id)}>
                            <Link href={`/asset/locations/${locKey(l.room_id, l.place_id)}`} className="group flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-3 transition hover:bg-canvas/60">
                              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
                                <Icon className="size-[18px]" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-semibold text-body group-hover:text-brand-700">{l.location ?? "In store"}</span>
                                <span className="block truncate text-xs text-muted">{l.room_id ? l.block : l.place_id ? "Shared place" : "Not assigned anywhere"}</span>
                              </span>
                              <AttentionChip damaged={Number(l.damaged)} repair={Number(l.repair)} />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {complaints.length > 0 && (
                    <div className={cn(attention.length > 0 && "border-t border-line")}>
                      <p className="flex items-center gap-2 bg-canvas/50 px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                        <MessageSquareWarning className="size-3.5" /> Open complaints about an item
                      </p>
                      <ul className="divide-y divide-line/70">
                        {complaints.map((c) => {
                          const st = COMPLAINT_STATUS[c.status as ComplaintStatus];
                          return (
                            <li key={c.id}>
                              <Link href={`/asset/items/${c.asset_id}`} className="group flex items-start gap-3 px-5 py-3 transition hover:bg-canvas/60">
                                <AssetTag no={c.asset_no} status={c.asset_status} className="mt-0.5" />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm font-semibold text-body group-hover:text-brand-700">{c.title}</span>
                                  <span className="block truncate text-xs text-muted">
                                    {c.ticket_no} · {c.location ?? "In store"} · {formatDate(c.created_at, { day: "numeric", month: "short" })}
                                  </span>
                                </span>
                                <Badge tone={st?.tone ?? "slate"} className="shrink-0">
                                  {st?.label ?? c.status}
                                </Badge>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </Card>

            {/* Assets by type */}
            <Card className="overflow-hidden">
              <CardHeader
                title="Assets by kind"
                description={`${byType.length} kind${byType.length === 1 ? "" : "s"} in ${byCategory.size} categor${byCategory.size === 1 ? "y" : "ies"}`}
                action={
                  <LinkButton href="/asset/items" variant="ghost" size="sm">
                    Register <ArrowRight className="size-3.5" />
                  </LinkButton>
                }
              />
              <div className="flex flex-wrap gap-1.5 border-b border-line/80 px-5 py-3">
                {[...byCategory.entries()]
                  .sort((a, b) => b[1] - a[1])
                  .map(([c, n]) => {
                    const Icon = categoryIcon(c);
                    return (
                      <Link
                        key={c}
                        href={`/asset/items?category=${encodeURIComponent(c)}`}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-body ring-1 ring-line transition hover:ring-brand-200 hover:text-brand-700"
                      >
                        <Icon className="size-3.5 text-brand-600" />
                        {cats[c] ?? c}
                        <span className="num text-muted">{n}</span>
                      </Link>
                    );
                  })}
              </div>
              <ul className="grid gap-x-6 px-5 py-2 md:grid-cols-2">
                {topTypes.map((r) => {
                  const Icon = typeIcon(r.name, r.category);
                  return (
                    <li key={r.id}>
                      <Link href={`/asset/items?type=${r.id}`} className="group flex items-center gap-3 py-2.5">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100">
                          <Icon className="size-[18px]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2 text-sm">
                            <span className="truncate font-semibold text-body group-hover:text-brand-700">{r.name}</span>
                            <span className="num shrink-0 font-semibold text-ink-900">{r.n}</span>
                          </span>
                          <span className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-canvas">
                            <span className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600" style={{ width: `${Math.max(3, (Number(r.n) / maxType) * 100)}%` }} />
                          </span>
                          {Number(r.bad) > 0 && <span className="mt-0.5 block text-[11px] font-semibold text-rose-600">{r.bad} need fixing</span>}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {byType.length > topTypes.length && (
                <Link href="/asset/items" className="flex items-center justify-center gap-2 border-t border-line/80 py-2.5 text-sm font-semibold text-brand-700 transition hover:bg-brand-50/50">
                  {byType.length - topTypes.length} more kind{byType.length - topTypes.length === 1 ? "" : "s"} in the register <ArrowRight className="size-3.5" />
                </Link>
              )}
            </Card>
          </div>

          <div className="min-w-0 space-y-6">
            {/* Places and rooms */}
            <Card className="overflow-hidden">
              <CardHeader
                title="Places"
                description="Kitchen, dining hall and other shared spaces"
                action={
                  <LinkButton href="/asset/locations" variant="ghost" size="sm">
                    All <ArrowRight className="size-3.5" />
                  </LinkButton>
                }
              />
              <ul className="divide-y divide-line">
                {places.map((p, i) => (
                  <li key={p.id}>
                    <Link href={`/asset/locations/${locKey(null, p.id)}`} className="group flex items-center gap-3 px-5 py-3 transition hover:bg-canvas/60">
                      <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-md", PLACE_TONES[i % PLACE_TONES.length])}>
                        {i === 0 ? <ChefHat className="size-5" /> : <MapPin className="size-5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink-900 group-hover:text-brand-700">{p.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {p.types} kind{Number(p.types) === 1 ? "" : "s"} of asset
                          {Number(p.bad) > 0 && <span className="font-semibold text-rose-600"> · {p.bad} need fixing</span>}
                        </span>
                      </span>
                      <span className="num text-xl font-semibold text-ink-900">{p.n}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {topRooms.length > 0 && (
                <div className="border-t border-line px-5 py-4">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">Rooms with most assets</p>
                  <div className="flex flex-wrap gap-2">
                    {topRooms.map((r) => (
                      <Link
                        key={r.id}
                        href={`/asset/locations/${locKey(r.id, null)}`}
                        title={r.block}
                        className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800 ring-1 ring-brand-100 hover:bg-brand-100"
                      >
                        <BedDouble className="size-3.5" /> {r.room_number} <span className="num text-brand-600/70">{r.n}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            {/* Recent activity */}
            <Card className="overflow-hidden">
              <CardHeader
                title="Recent activity"
                description="Assets added, moved or changed"
                action={
                  <LinkButton href="/asset/labels" variant="ghost" size="sm">
                    <Tags className="size-3.5" /> Labels
                  </LinkButton>
                }
              />
              {recent.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted">Nothing yet.</p>
              ) : (
                <ol className="relative px-5 py-2">
                  {recent.map((m, i) => (
                    <li key={m.id} className="relative flex gap-3 py-2.5">
                      {i < recent.length - 1 && <span className="absolute left-[5px] top-6 -bottom-1 w-px bg-line" aria-hidden />}
                      <span
                        className={cn(
                          "relative mt-1.5 size-[11px] shrink-0 rounded-full ring-4 ring-white",
                          m.action === "added" ? "bg-brand-500" : m.action === "moved" ? "bg-sky-400" : (STATUS_DOT[m.to_status ?? ""] ?? "bg-stone-300")
                        )}
                        aria-hidden
                      />
                      <Link href={`/asset/items/${m.asset_id}`} className="group min-w-0 flex-1 text-sm">
                        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 font-medium text-body">
                          <AssetTag no={m.asset_no} />
                          <span className="group-hover:text-brand-700">
                            {m.type} {m.action === "added" ? "added" : m.action === "moved" ? "moved" : "marked"}
                          </span>
                          {m.action === "status" ? (
                            <Badge tone={ASSET_STATUS[m.to_status ?? ""]?.tone ?? "slate"}>{ASSET_STATUS[m.to_status ?? ""]?.label ?? m.to_status}</Badge>
                          ) : (
                            <span className="group-hover:text-brand-700">to {m.location ?? "the store"}</span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">
                          {formatDate(m.moved_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                          {m.by ? ` · ${m.by}` : ""}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
