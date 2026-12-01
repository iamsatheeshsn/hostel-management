import type { Metadata } from "next";
import { Boxes, Building2, MapPin, Tags } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query } from "@/lib/db";
import { masterLabels, masterOptions } from "@/lib/masters";
import { cn } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { PlaceButton, TypeButton } from "./setup-forms";
import { categoryStyle, tagNo } from "./category-style";

export const metadata: Metadata = { title: "Types & places" };

/** "12 items" / "Not used yet" at the end of a row. */
function UsedCount({ n, unit }: { n: number; unit: string }) {
  return (
    <div className="w-14 shrink-0 text-right sm:w-16">
      {n > 0 ? (
        <>
          <p className="num text-[15px] font-semibold leading-tight text-ink-900">{n.toLocaleString("en-IN")}</p>
          <p className="text-[11px] text-muted">
            {unit}
            {n === 1 ? "" : "s"}
          </p>
        </>
      ) : (
        <p className="text-[11px] leading-tight text-muted">Not used yet</p>
      )}
    </div>
  );
}

export default async function AssetSetup() {
  await requirePage("assets", "edit");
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

  // Types grouped by category, in the order of the category list (unknown categories last)
  const order = [...new Set([...categories.map((c) => c.value), ...types.map((t) => t.category)])];
  const groups = order.map((c) => ({ cat: c, list: types.filter((t) => t.category === c) })).filter((g) => g.list.length > 0);
  const totalAssets = types.reduce((a, t) => a + Number(t.used), 0);
  const inPlaces = places.reduce((a, p) => a + Number(p.used), 0);

  const stat = (icon: React.ReactNode, value: number, label: string) => (
    <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs text-muted shadow-sm ring-1 ring-line">
      <span className="text-brand-600">{icon}</span>
      <b className="num text-[13px] font-semibold text-ink-900">{value.toLocaleString("en-IN")}</b> {label}
    </span>
  );

  return (
    <>
      <PageHeader
        title="Types & places"
        description="Kinds of assets with their number prefixes, and the shared places assets can be kept in. Categories are edited in Masters."
        crumbs={[{ label: "Assets", href: "/asset" }, { label: "Types & places" }]}
        actions={
          <div className="flex flex-wrap gap-2">
            {stat(<Tags className="size-3.5" />, types.length, types.length === 1 ? "kind" : "kinds")}
            {stat(<Boxes className="size-3.5" />, totalAssets, totalAssets === 1 ? "asset" : "assets")}
            {stat(<MapPin className="size-3.5" />, places.length, places.length === 1 ? "place" : "places")}
          </div>
        }
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* Asset types */}
        <Card className="overflow-hidden">
          <CardHeader title="Asset types" description={`${types.length} kind${types.length === 1 ? "" : "s"} of asset in ${groups.length} categor${groups.length === 1 ? "y" : "ies"}`} />
          <TypeButton categories={catOptions} />
          {types.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted">No asset types yet. Add the first one above.</p>
          ) : (
            groups.map(({ cat, list }) => {
              const { icon: Icon, cls } = categoryStyle(cat);
              const items = list.reduce((a, t) => a + Number(t.used), 0);
              return (
                <section key={cat} className="border-t border-line first-of-type:border-t-0">
                  <div className="flex items-center justify-between gap-3 border-b border-line bg-canvas/60 px-4 py-2 sm:px-5">
                    <p className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                      <Icon className="size-3.5 shrink-0" /> <span className="truncate">{cats[cat] ?? cat}</span>
                    </p>
                    <p className="shrink-0 text-[11px] text-muted">
                      {list.length} kind{list.length === 1 ? "" : "s"} · {items.toLocaleString("en-IN")} item{items === 1 ? "" : "s"}
                    </p>
                  </div>
                  <ul className="divide-y divide-line">
                    {list.map((t) => (
                      <li key={t.id} className={cn("flex items-center gap-3 px-4 py-3 transition hover:bg-canvas/40 sm:px-5", !t.is_active && "bg-stone-50/70")}>
                        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", t.is_active ? cls : "bg-stone-100 text-stone-400")}>
                          <Icon className="size-[18px]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className={cn("truncate font-semibold", t.is_active ? "text-ink-900" : "text-muted")}>{t.name}</span>
                            {!t.is_active && <Badge>Switched off</Badge>}
                          </p>
                          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                            <span className="rounded-md bg-ink-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-saffron-300">{t.prefix}</span>
                            <span className="font-mono">{t.next_no > 1 ? `next ${tagNo(t.prefix, t.next_no)}` : `starts ${tagNo(t.prefix, 1)}`}</span>
                          </p>
                        </div>
                        <UsedCount n={Number(t.used)} unit="item" />
                        <TypeButton type={t} categories={catOptions} />
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })
          )}
        </Card>

        {/* Places */}
        <Card className="overflow-hidden">
          <CardHeader title="Places" description={`${places.length} shared place${places.length === 1 ? "" : "s"} · ${inPlaces.toLocaleString("en-IN")} asset${inPlaces === 1 ? "" : "s"} kept in them`} />
          <PlaceButton />
          {places.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted">No places yet. Add the first one above.</p>
          ) : (
            <ul className="divide-y divide-line">
              {places.map((p) => (
                <li key={p.id} className={cn("flex items-center gap-3 px-4 py-3 transition hover:bg-canvas/40 sm:px-5", !p.is_active && "bg-stone-50/70")}>
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", p.is_active ? "bg-brand-50 text-brand-600" : "bg-stone-100 text-stone-400")}>
                    <MapPin className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className={cn("truncate font-semibold", p.is_active ? "text-ink-900" : "text-muted")}>{p.name}</span>
                      {!p.is_active && <Badge>Switched off</Badge>}
                    </p>
                    <p className="mt-1 text-xs">
                      <span className="rounded-md bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-semibold text-body ring-1 ring-line">{p.code}</span>
                    </p>
                  </div>
                  <UsedCount n={Number(p.used)} unit="asset" />
                  <PlaceButton place={p} />
                </li>
              ))}
            </ul>
          )}
          <p className="flex items-center gap-2 border-t border-line bg-canvas/50 px-4 py-3 text-xs text-muted sm:px-5">
            <Building2 className="size-3.5 shrink-0" /> Student rooms aren&apos;t listed here: they are added in Hostel setup.
          </p>
        </Card>
      </div>
    </>
  );
}
