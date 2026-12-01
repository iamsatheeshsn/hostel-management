import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BedDouble, Boxes, ChefHat, ChevronDown, ChevronRight, Layers, MapPin, PackagePlus, Tags, Warehouse } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { ASSET_STATUS, parseLoc } from "@/lib/assets";
import { masterLabels } from "@/lib/masters";
import { money } from "@/lib/inventory";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { perms } from "@/lib/rbac";
import { AssetTag, CONDITIONS, ConditionBar, STATUS_DOT, isBad, typeIcon } from "../../dashboard-ui";

export const metadata: Metadata = { title: "Location" };

/** Items shown per kind before the rest fold away. */
const FOLD = 12;

type Item = {
  id: number;
  asset_no: string;
  type_id: number;
  type: string;
  category: string;
  status: string;
  purchase_date: string | null;
  cost: number | null;
  warranty_until: string | null;
};

export default async function LocationDetail({ params }: { params: Promise<{ key: string }> }) {
  await requirePage("assets");
  const may = await perms("assets");
  const key = (await params).key;
  const loc = parseLoc(key);
  if (!loc) notFound();

  let title = "In store";
  let sub = "Assets not assigned to any room or place";
  let chips: string[] = ["Not assigned anywhere"];
  let kind: "room" | "place" | "store" = "store";
  if (loc.roomId) {
    const r = await queryOne<{ room_number: string; block: string; floor: string; capacity: number }>(
      "SELECT r.room_number, b.name AS block, f.name AS floor, r.capacity FROM rooms r JOIN blocks b ON b.id = r.block_id JOIN floors f ON f.id = r.floor_id WHERE r.id = ?",
      [loc.roomId]
    );
    if (!r) notFound();
    title = `Room ${r.room_number}`;
    sub = `${r.block} · ${r.floor} · ${r.capacity}-bed room`;
    chips = [r.block, r.floor, `${r.capacity}-bed room`];
    kind = "room";
  } else if (loc.placeId) {
    const p = await queryOne<{ name: string }>("SELECT name FROM places WHERE id = ?", [loc.placeId]);
    if (!p) notFound();
    title = p.name;
    sub = "Shared place";
    chips = ["Shared place"];
    kind = "place";
  }

  const where = loc.roomId ? "a.room_id = ?" : loc.placeId ? "a.place_id = ?" : "a.room_id IS NULL AND a.place_id IS NULL";
  const args = loc.roomId ? [loc.roomId] : loc.placeId ? [loc.placeId] : [];
  const [items, cats] = await Promise.all([
    query<Item>(
      `SELECT a.id, a.asset_no, t.id AS type_id, t.name AS type, t.category, a.status, a.purchase_date, a.cost, a.warranty_until
         FROM assets a JOIN asset_types t ON t.id = a.asset_type_id
        WHERE ${where} AND a.status <> 'disposed' ORDER BY t.name, a.asset_no`,
      args
    ),
    masterLabels("asset_category"),
  ]);
  const byType = new Map<number, Item[]>();
  items.forEach((i) => byType.set(i.type_id, [...(byType.get(i.type_id) ?? []), i]));

  const counts: Record<string, number> = {};
  items.forEach((i) => (counts[i.status] = (counts[i.status] ?? 0) + 1));
  const value = items.reduce((s, i) => s + Number(i.cost ?? 0), 0);
  const needFix = (counts.repair ?? 0) + (counts.damaged ?? 0);
  const HeroIcon = kind === "room" ? BedDouble : kind === "place" ? (/kitchen/i.test(title) ? ChefHat : MapPin) : Warehouse;

  const figures = [
    { label: "Items", value: items.length, icon: Boxes, cls: "text-saffron-300" },
    { label: "Kinds", value: byType.size, icon: Layers, cls: "text-saffron-300" },
    ...CONDITIONS.map((c) => ({ label: ASSET_STATUS[c].label, value: counts[c] ?? 0, icon: null, cls: STATUS_DOT[c] })),
  ];

  return (
    <>
      <nav className="mb-4 flex flex-wrap items-center gap-1 text-xs font-semibold text-muted">
        <Link href="/asset/locations" className="rounded-full bg-white px-2.5 py-1 text-brand-700 shadow-sm ring-1 ring-line transition hover:ring-brand-200">
          Locations
        </Link>
        <ChevronRight className="size-3" />
        <span className="px-1 text-body">{title}</span>
      </nav>

      {/* Location overview */}
      <section className="hero-mesh relative isolate mb-6 animate-fade-up overflow-clip rounded-[28px] p-5 text-white shadow-[0_24px_50px_-24px] shadow-brand-900/50 sm:p-7">
        <div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden />
        <HeroIcon className="pointer-events-none absolute -bottom-10 -right-6 -z-10 size-56 text-white/[0.05]" aria-hidden />
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-5">
            <div className="grid size-16 shrink-0 place-items-center rounded-3xl bg-white/12 text-saffron-300 ring-1 ring-white/20 backdrop-blur sm:size-20">
              <HeroIcon className="size-8 sm:size-9" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate font-display text-2xl font-medium tracking-tight sm:text-[34px]">{title}</h1>
              <p className="mt-0.5 text-sm text-white/70">
                {sub} · {items.length} asset{items.length === 1 ? "" : "s"}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                {chips.map((c) => (
                  <span key={c} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-white/85 ring-1 ring-white/15">
                    {c}
                  </span>
                ))}
                {needFix > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron-400 px-2.5 py-1 text-ink-900">
                    {needFix} need{needFix === 1 ? "s" : ""} fixing
                  </span>
                )}
              </div>
            </div>
          </div>
          {(items.length > 0 || may.add) && (
            <div className="flex shrink-0 flex-wrap gap-2">
              {items.length > 0 && (
                <LinkButton href={`/asset/labels?loc=${key}`} variant="secondary" className="border-white/15 bg-white/10 text-white hover:bg-white/15">
                  <Tags className="size-4" /> Print labels
                </LinkButton>
              )}
              {may.add && (
                <LinkButton href={`/asset/new?loc=${key}`} className="bg-saffron-400 text-ink-900 shadow-lg shadow-black/20 hover:bg-saffron-300">
                  <PackagePlus className="size-4" /> Add assets here
                </LinkButton>
              )}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="mt-6 rounded-[22px] bg-black/15 p-4 ring-1 ring-white/10 sm:p-5">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {figures.map((f) => (
                <div key={f.label} className="min-w-0 rounded-2xl bg-white/[0.07] px-3 py-2 ring-1 ring-white/10">
                  <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-white/60">
                    {f.icon ? <f.icon className={cn("size-3.5 shrink-0", f.cls)} /> : <span className={cn("size-2 shrink-0 rounded-full", f.cls)} />}
                    <span className="truncate">{f.label}</span>
                  </p>
                  <p className="num text-xl font-semibold leading-tight">{f.value}</p>
                </div>
              ))}
            </div>
            <ConditionBar counts={counts} dark className="mt-4" />
            {value > 0 && (
              <p className="mt-2 text-right text-xs font-semibold text-white/65">
                <span className="num text-white">{money(value)}</span> worth on record
              </p>
            )}
          </div>
        )}
      </section>

      {items.length === 0 ? (
        <Card>
          <EmptyState icon={<Boxes className="size-6" />} title="Nothing here yet" description="Add assets to this location, or move some here from the register." action={may.add && <LinkButton href={`/asset/new?loc=${key}`}>Add assets here</LinkButton>} />
        </Card>
      ) : (
        <div className="space-y-5">
          {[...byType.values()].map((raw) => {
            // Items needing attention first, then by number
            const list = [...raw].sort((a, b) => Number(isBad(b.status)) - Number(isBad(a.status)));
            const t = list[0];
            const Icon = typeIcon(t.type, t.category);
            const typeCounts = Object.entries(list.reduce<Record<string, number>>((acc, i) => ((acc[i.status] = (acc[i.status] ?? 0) + 1), acc), {}));
            const typeValue = list.reduce((s, i) => s + Number(i.cost ?? 0), 0);
            const head = list.slice(0, FOLD);
            const rest = list.slice(FOLD);
            return (
              <Card key={t.type_id} className="overflow-hidden">
                <div className="flex flex-wrap items-center gap-3 border-b border-line/80 bg-gradient-to-r from-brand-50/80 via-white to-saffron-50/50 px-5 py-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-md">
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink-900">
                      {t.type} <span className="num font-normal text-muted">×{list.length}</span>
                    </p>
                    <p className="truncate text-xs text-muted">
                      {cats[t.category] ?? t.category}
                      {typeValue > 0 ? ` · ${money(typeValue)}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {typeCounts.map(([s, n]) => (
                      <Badge key={s} tone={ASSET_STATUS[s]?.tone ?? "slate"}>
                        {n} {ASSET_STATUS[s]?.label.toLowerCase() ?? s}
                      </Badge>
                    ))}
                  </div>
                </div>
                <ItemGrid items={head} />
                {rest.length > 0 && (
                  <details className="group border-t border-line/70">
                    <summary className="flex cursor-pointer list-none items-center justify-center gap-1.5 py-2.5 text-sm font-semibold text-brand-700 transition hover:bg-brand-50/50 [&::-webkit-details-marker]:hidden">
                      <span className="group-open:hidden">Show {rest.length} more</span>
                      <span className="hidden group-open:inline">Show fewer</span>
                      <ChevronDown className="size-4 transition group-open:rotate-180" />
                    </summary>
                    <ItemGrid items={rest} />
                  </details>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

function ItemGrid({ items }: { items: Item[] }) {
  return (
    <ul className="grid gap-2 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-3">
      {items.map((i) => {
        const st = ASSET_STATUS[i.status];
        const details = [i.purchase_date ? `Bought ${formatDate(i.purchase_date)}` : null, i.cost != null ? money(i.cost) : null].filter(Boolean).join(" · ");
        return (
          <li key={i.id}>
            <Link
              href={`/asset/items/${i.id}`}
              className={cn(
                "group flex h-full min-w-0 flex-col gap-1.5 rounded-2xl border px-3 py-2.5 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-pop",
                isBad(i.status) ? "border-rose-200 bg-rose-50/40" : "border-line bg-white"
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <AssetTag no={i.asset_no} status={i.status} />
                <Badge tone={st?.tone ?? "slate"} dot>
                  {st?.label ?? i.status}
                </Badge>
              </span>
              <span className="truncate text-[11.5px] text-muted">
                {details || "No purchase details"}
                {i.warranty_until ? ` · warranty to ${formatDate(i.warranty_until, { month: "short", year: "numeric" })}` : ""}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
