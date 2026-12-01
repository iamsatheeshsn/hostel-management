import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, Building2, ChefHat, MapPin, Search, TriangleAlert, Warehouse } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { locKey } from "@/lib/assets";
import { masterLabels } from "@/lib/masters";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { AttentionChip, categoryIcon } from "../dashboard-ui";

export const metadata: Metadata = { title: "Locations" };

const PLACE_TONES = ["from-amber-300 to-orange-500", "from-sky-400 to-blue-600", "from-violet-400 to-fuchsia-600", "from-teal-400 to-emerald-600", "from-rose-400 to-pink-600"];

type Room = { id: number; room_number: string; block_id: number; block: string; block_code: string; floor_id: number; floor: string; level: number; n: number; damaged: number; repair: number };

export default async function LocationsPage({ searchParams }: { searchParams: Promise<{ q?: string; f?: string }> }) {
  await requirePage("assets");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const f = sp.f === "attention" || sp.f === "empty" ? sp.f : null;
  const [places, rooms, store, roomCats, cats] = await Promise.all([
    query<{ id: number; name: string; n: number; types: number; damaged: number; repair: number }>(
      `SELECT pl.id, pl.name, COUNT(a.id) AS n, COUNT(DISTINCT a.asset_type_id) AS types,
              SUM(a.status = 'damaged') AS damaged, SUM(a.status = 'repair') AS repair FROM places pl
         LEFT JOIN assets a ON a.place_id = pl.id AND a.status <> 'disposed' WHERE pl.is_active = 1 GROUP BY pl.id ORDER BY pl.sort_order, pl.name`
    ),
    query<Room>(
      `SELECT r.id, r.room_number, b.id AS block_id, b.name AS block, b.code AS block_code, f.id AS floor_id, f.name AS floor, f.level,
              COUNT(a.id) AS n, SUM(a.status = 'damaged') AS damaged, SUM(a.status = 'repair') AS repair
         FROM rooms r JOIN blocks b ON b.id = r.block_id JOIN floors f ON f.id = r.floor_id
         LEFT JOIN assets a ON a.room_id = r.id AND a.status <> 'disposed'
        WHERE b.is_active = 1 GROUP BY r.id ORDER BY b.code, f.level, r.room_number`
    ),
    queryOne<{ n: number; damaged: number; repair: number }>(
      `SELECT COUNT(*) AS n, SUM(status = 'damaged') AS damaged, SUM(status = 'repair') AS repair
         FROM assets WHERE room_id IS NULL AND place_id IS NULL AND status <> 'disposed'`
    ),
    // What kinds of things each room holds, for the small icons on the room tiles
    query<{ room_id: number; category: string; n: number }>(
      `SELECT a.room_id, t.category, COUNT(*) AS n FROM assets a JOIN asset_types t ON t.id = a.asset_type_id
        WHERE a.room_id IS NOT NULL AND a.status <> 'disposed' GROUP BY a.room_id, t.category`
    ),
    masterLabels("asset_category"),
  ]);

  const catsByRoom = new Map<number, { category: string; n: number }[]>();
  roomCats.forEach((c) => catsByRoom.set(c.room_id, [...(catsByRoom.get(c.room_id) ?? []), { category: c.category, n: Number(c.n) }]));
  catsByRoom.forEach((l) => l.sort((a, b) => b.n - a.n));

  const bad = (x: { damaged: number | null; repair: number | null }) => Number(x.damaged ?? 0) + Number(x.repair ?? 0);
  const storeN = Number(store?.n ?? 0);
  const storeBad = store ? bad(store) : 0;

  // Totals for the summary (always over everything, not the filtered view)
  const inRooms = rooms.reduce((s, r) => s + Number(r.n), 0);
  const inPlaces = places.reduce((s, p) => s + Number(p.n), 0);
  const all = inRooms + inPlaces + storeN;
  const attentionCount = rooms.filter((r) => bad(r) > 0).length + places.filter((p) => bad(p) > 0).length + (storeBad > 0 ? 1 : 0);
  const emptyRooms = rooms.filter((r) => Number(r.n) === 0).length;
  const furnished = rooms.length - emptyRooms;

  // Filtered view
  const placeMatch = (name: string, n: number, b: number) => (!q || name.toLowerCase().includes(q)) && (f === "attention" ? b > 0 : f === "empty" ? n === 0 : true);
  const shownPlaces = places.filter((p) => placeMatch(p.name, Number(p.n), bad(p)));
  const showStore = placeMatch("in store", storeN, storeBad) && f !== "empty";
  const shownRooms = rooms.filter(
    (r) =>
      (!q || r.room_number.toLowerCase().includes(q) || r.block.toLowerCase().includes(q) || r.block_code.toLowerCase() === q) &&
      (f === "attention" ? bad(r) > 0 : f === "empty" ? Number(r.n) === 0 : true)
  );
  const blocks = new Map<number, { name: string; code: string; floors: Map<number, { name: string; level: number; rooms: Room[] }> }>();
  for (const r of shownRooms) {
    if (!blocks.has(r.block_id)) blocks.set(r.block_id, { name: r.block, code: r.block_code, floors: new Map() });
    const b = blocks.get(r.block_id)!;
    if (!b.floors.has(r.floor_id)) b.floors.set(r.floor_id, { name: r.floor, level: Number(r.level), rooms: [] });
    b.floors.get(r.floor_id)!.rooms.push(r);
  }
  const nothing = shownPlaces.length === 0 && !showStore && shownRooms.length === 0;

  const link = (o: { q?: string; f?: string | null }) => {
    const p = new URLSearchParams();
    Object.entries({ q: sp.q?.trim(), f, ...o }).forEach(([k, v]) => v && p.set(k, String(v)));
    return `/asset/locations${p.size ? `?${p}` : ""}`;
  };
  const chip = (on: boolean) =>
    cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition", on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body");
  const share = [
    { label: "In rooms", n: inRooms, cls: "bg-brand-500" },
    { label: "In shared places", n: inPlaces, cls: "bg-saffron-400" },
    { label: "In store", n: storeN, cls: "bg-stone-400" },
  ];

  return (
    <>
      <PageHeader title="Locations" description="Where every asset is: shared places like the kitchen, and each student room." crumbs={[{ label: "Assets", href: "/asset" }, { label: "Locations" }]} />

      {/* Summary */}
      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-muted">Where the assets are</p>
            <p className="mt-0.5 font-display text-2xl font-semibold text-ink-900">
              <span className="num">{all}</span> assets in {furnished} room{furnished === 1 ? "" : "s"} and {places.length} place{places.length === 1 ? "" : "s"}
            </p>
          </div>
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-lg shadow-brand-500/30">
            <MapPin className="size-5" />
          </span>
        </div>
        <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-canvas ring-1 ring-inset ring-line">
          {share.map((s) => (s.n ? <span key={s.label} title={`${s.label}: ${s.n}`} className={s.cls} style={{ width: `${(s.n / Math.max(1, all)) * 100}%` }} /> : null))}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
          {share.map((s) => (
            <span key={s.label} className="inline-flex items-center gap-1.5 text-xs">
              <span className={cn("size-2.5 rounded-full", s.cls)} />
              <span className="font-semibold text-body">{s.label}</span>
              <span className="num text-muted">{s.n}</span>
            </span>
          ))}
        </div>
      </Card>

      {/* Filters */}
      <Card className="mb-6 flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          <Link href={link({ f: null })} className={chip(!f)}>
            All <span className="opacity-60">{rooms.length + places.length + 1}</span>
          </Link>
          <Link href={link({ f: "attention" })} className={cn(chip(f === "attention"), f !== "attention" && attentionCount > 0 && "text-rose-700 ring-rose-200")}>
            <TriangleAlert className="size-3.5" /> Needs attention <span className="opacity-60">{attentionCount}</span>
          </Link>
          <Link href={link({ f: "empty" })} className={chip(f === "empty")}>
            Empty rooms <span className="opacity-60">{emptyRooms}</span>
          </Link>
        </div>
        <form className="relative w-full shrink-0 lg:w-64" action="/asset/locations">
          {f && <input type="hidden" name="f" value={f} />}
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
          <input
            name="q"
            defaultValue={sp.q ?? ""}
            placeholder="Room number, block or place…"
            className="h-10 w-full rounded-xl border border-line-strong bg-white pl-10 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
          />
        </form>
      </Card>

      {(q || f) && (
        <div className="-mt-3 mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-brand-50/70 px-4 py-2.5 text-sm text-brand-800 ring-1 ring-brand-100">
          <span>
            {shownRooms.length} room{shownRooms.length === 1 ? "" : "s"} and {shownPlaces.length + (showStore ? 1 : 0)} place{shownPlaces.length + (showStore ? 1 : 0) === 1 ? "" : "s"}
            {f === "attention" ? " with damaged or under-repair items" : f === "empty" ? " with nothing in them" : ""}
            {q ? ` matching “${sp.q?.trim()}”` : ""}
          </span>
          <Link href="/asset/locations" className="font-semibold">
            Show all
          </Link>
        </div>
      )}

      {nothing ? (
        <Card>
          <EmptyState icon={<MapPin className="size-6" />} title="No locations here" description="Try another search, or show every location." action={<Link href="/asset/locations" className="text-sm font-semibold text-brand-700 hover:underline">Show all locations</Link>} />
        </Card>
      ) : (
        <div className="space-y-6">
          {(shownPlaces.length > 0 || showStore) && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 px-1 text-[11px] font-bold uppercase tracking-wider text-muted">
                <MapPin className="size-3.5" /> Shared places
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
                {shownPlaces.map((p) => {
                  const i = places.indexOf(p);
                  return (
                    <PlaceTile
                      key={p.id}
                      href={`/asset/locations/${locKey(null, p.id)}`}
                      name={p.name}
                      sub={`${p.types} kind${Number(p.types) === 1 ? "" : "s"} of asset`}
                      n={Number(p.n)}
                      damaged={Number(p.damaged ?? 0)}
                      repair={Number(p.repair ?? 0)}
                      tone={PLACE_TONES[i % PLACE_TONES.length]}
                      icon={i === 0 ? <ChefHat className="size-6" /> : <MapPin className="size-6" />}
                    />
                  );
                })}
                {showStore && (
                  <PlaceTile
                    href="/asset/locations/store"
                    name="In store"
                    sub="Not assigned anywhere yet"
                    n={storeN}
                    damaged={Number(store?.damaged ?? 0)}
                    repair={Number(store?.repair ?? 0)}
                    tone="from-stone-400 to-stone-600"
                    icon={<Warehouse className="size-6" />}
                  />
                )}
              </div>
            </section>
          )}

          {[...blocks.values()].map((b) => {
            const floors = [...b.floors.values()];
            const list = floors.flatMap((fl) => fl.rooms);
            const items = list.reduce((s, r) => s + Number(r.n), 0);
            const dmg = list.reduce((s, r) => s + Number(r.damaged ?? 0), 0);
            const rep = list.reduce((s, r) => s + Number(r.repair ?? 0), 0);
            return (
              <Card key={b.code} className="overflow-hidden">
                <div className="flex flex-wrap items-center gap-3 border-b border-line/80 bg-gradient-to-r from-brand-50/80 via-white to-saffron-50/50 px-5 py-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-ink-900 font-display text-sm font-semibold text-saffron-300">{b.code}</span>
                  <div className="min-w-0 flex-1">
                    <h3 className="flex items-center gap-2 truncate text-[15px] font-semibold text-ink-900">
                      <Building2 className="size-4 shrink-0 text-brand-600" /> {b.name}
                    </h3>
                    <p className="text-[13px] text-muted">
                      {floors.length} floor{floors.length === 1 ? "" : "s"} · {list.length} room{list.length === 1 ? "" : "s"} · <span className="num">{items}</span> asset{items === 1 ? "" : "s"}
                    </p>
                  </div>
                  <AttentionChip damaged={dmg} repair={rep} />
                </div>
                <div className="divide-y divide-line/70">
                  {floors.map((fl) => {
                    const flItems = fl.rooms.reduce((s, r) => s + Number(r.n), 0);
                    return (
                      <div key={`${b.code}-${fl.level}-${fl.name}`} className="p-4 sm:p-5">
                        <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-muted">
                          <span className="grid size-6 place-items-center rounded-lg bg-canvas font-display text-[11px] font-bold text-ink-900 ring-1 ring-line">{fl.level === 0 ? "G" : fl.level}</span>
                          <span className="text-body">{fl.name}</span>
                          <span>
                            · {fl.rooms.length} room{fl.rooms.length === 1 ? "" : "s"} · {flItems} asset{flItems === 1 ? "" : "s"}
                          </span>
                        </p>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
                          {fl.rooms.map((r) => (
                            <RoomTile key={r.id} room={r} cats={catsByRoom.get(r.id) ?? []} catLabels={cats} />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

function PlaceTile({ href, name, sub, n, damaged, repair, tone, icon }: { href: string; name: string; sub: string; n: number; damaged: number; repair: number; tone: string; icon: React.ReactNode }) {
  return (
    <Link href={href} className="group">
      <Card className={cn("flex h-full items-center gap-4 p-4 transition group-hover:-translate-y-0.5 group-hover:shadow-pop", damaged + repair > 0 && "ring-1 ring-rose-200")}>
        <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg", tone)}>{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-semibold text-ink-900 group-hover:text-brand-700">{name}</p>
          <p className="truncate text-xs text-muted">{sub}</p>
          {damaged + repair > 0 && <AttentionChip damaged={damaged} repair={repair} className="mt-1.5" />}
        </div>
        <p className="num shrink-0 text-3xl font-semibold text-ink-900">{n}</p>
      </Card>
    </Link>
  );
}

function RoomTile({ room: r, cats, catLabels }: { room: Room; cats: { category: string; n: number }[]; catLabels: Record<string, string> }) {
  const n = Number(r.n);
  const bad = Number(r.damaged ?? 0) + Number(r.repair ?? 0);
  return (
    <Link
      href={`/asset/locations/${locKey(r.id, null)}`}
      className={cn(
        "group flex min-w-0 flex-col rounded-2xl border p-3 transition hover:-translate-y-0.5 hover:border-brand-400 hover:shadow-pop",
        bad > 0 ? "border-rose-200 bg-rose-50/50" : n === 0 ? "border-dashed border-line-strong bg-white" : "border-line bg-gradient-to-br from-brand-50/70 to-white"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <BedDouble className={cn("size-4 shrink-0", n === 0 ? "text-ink-300" : "text-brand-600")} />
          <span className="num truncate text-lg font-semibold leading-tight text-ink-900">{r.room_number}</span>
        </span>
        {bad > 0 && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700" title={`${r.damaged ?? 0} damaged · ${r.repair ?? 0} under repair`}>
            <TriangleAlert className="size-3" /> {bad}
          </span>
        )}
      </div>
      <p className="mt-0.5 text-[11px] font-medium text-muted">{n === 0 ? "No assets yet" : `${n} asset${n === 1 ? "" : "s"}`}</p>
      {cats.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-x-2 gap-y-1">
          {cats.slice(0, 4).map((c) => {
            const Icon = categoryIcon(c.category);
            return (
              <span key={c.category} title={`${catLabels[c.category] ?? c.category}: ${c.n}`} className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-body">
                <Icon className="size-3.5 text-brand-600/80" />
                <span className="num">{c.n}</span>
              </span>
            );
          })}
        </div>
      )}
    </Link>
  );
}
