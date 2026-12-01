import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Boxes, IndianRupee, Layers, PackagePlus, Search, ShieldCheck, Wrench, X } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query } from "@/lib/db";
import { ASSET_STATUS, LOCATION_SQL, locationOptions, parseLoc } from "@/lib/assets";
import { masterLabels } from "@/lib/masters";
import { paginate } from "@/lib/paging";
import { cn, today } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Pagination } from "@/components/ui/pagination";
import { LocationSelect } from "@/components/assets/location-select";
import { RegisterTable, type RegisterRow } from "./register-table";
import { ageText, assetIcon, categoryTile, rupees, TONE_BAR } from "./asset-meta";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Asset register" };

type Sp = { q?: string; type?: string; category?: string; loc?: string; status?: string; page?: string };

export default async function AssetRegister({ searchParams }: { searchParams: Promise<Sp> }) {
  await requirePage("assets");
  const may = await perms("assets");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const where: string[] = [];
  const params: (string | number | null)[] = [];
  if (q) {
    where.push("(a.asset_no LIKE ? OR t.name LIKE ? OR a.supplier LIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (Number(sp.type)) {
    where.push("a.asset_type_id = ?");
    params.push(Number(sp.type));
  }
  if (sp.category) {
    where.push("t.category = ?");
    params.push(sp.category);
  }
  const loc = parseLoc(sp.loc);
  if (loc) {
    if (loc.roomId) where.push("a.room_id = ?"), params.push(loc.roomId);
    else if (loc.placeId) where.push("a.place_id = ?"), params.push(loc.placeId);
    else where.push("a.room_id IS NULL AND a.place_id IS NULL");
  }
  if (sp.status && ASSET_STATUS[sp.status]) {
    where.push("a.status = ?");
    params.push(sp.status);
  } else where.push("a.status <> 'disposed'");

  const [paged, types, cats, locations, counts, catCounts, attention] = await Promise.all([
    paginate<Omit<RegisterRow, "statusLabel" | "statusTone" | "category_code" | "age">>(
      `SELECT a.id, a.asset_no, t.name AS type, t.category, ${LOCATION_SQL} AS location, IF(r.id IS NULL, NULL, b.name) AS block, a.status, a.purchase_date, a.cost
         FROM assets a JOIN asset_types t ON t.id = a.asset_type_id
         LEFT JOIN rooms r ON r.id = a.room_id LEFT JOIN blocks b ON b.id = r.block_id LEFT JOIN places pl ON pl.id = a.place_id
        WHERE ${where.join(" AND ")}
        ORDER BY t.name, a.asset_no`,
      params,
      sp.page,
      25
    ),
    query<{ id: number; name: string }>("SELECT id, name FROM asset_types ORDER BY name"),
    masterLabels("asset_category"),
    locationOptions(),
    query<{ status: string; n: number; value: number | null }>("SELECT status, COUNT(*) AS n, SUM(cost) AS value FROM assets GROUP BY status"),
    query<{ category: string; n: number }>(
      "SELECT t.category, COUNT(*) AS n FROM assets a JOIN asset_types t ON t.id = a.asset_type_id WHERE a.status <> 'disposed' GROUP BY t.category"
    ),
    query<{ id: number; asset_no: string; type: string; category: string; status: string; location: string | null; block: string | null }>(
      `SELECT a.id, a.asset_no, t.name AS type, t.category, a.status, ${LOCATION_SQL} AS location, IF(r.id IS NULL, NULL, b.name) AS block
         FROM assets a JOIN asset_types t ON t.id = a.asset_type_id
         LEFT JOIN rooms r ON r.id = a.room_id LEFT JOIN blocks b ON b.id = r.block_id LEFT JOIN places pl ON pl.id = a.place_id
        WHERE a.status IN ('damaged', 'repair')
        ORDER BY a.updated_at DESC, a.id DESC LIMIT 5`
    ),
  ]);
  const now = today();
  const rows: RegisterRow[] = paged.rows.map((r) => ({
    ...r,
    category: cats[r.category] ?? r.category,
    category_code: r.category,
    statusLabel: ASSET_STATUS[r.status]?.label ?? r.status,
    statusTone: ASSET_STATUS[r.status]?.tone ?? "slate",
    age: ageText(r.purchase_date, now),
  }));
  const countOf: Record<string, number> = Object.fromEntries(counts.map((c) => [c.status, Number(c.n)]));
  const valueOf: Record<string, number> = Object.fromEntries(counts.map((c) => [c.status, Number(c.value ?? 0)]));
  const disposed = countOf.disposed ?? 0;
  const inService = counts.reduce((s, c) => s + Number(c.n), 0) - disposed;
  const value = Object.entries(valueOf).reduce((s, [k, v]) => (k === "disposed" ? s : s + v), 0);
  const needsCare = (countOf.repair ?? 0) + (countOf.damaged ?? 0);
  const catCount: Record<string, number> = Object.fromEntries(catCounts.map((c) => [c.category, Number(c.n)]));

  const link = (o: Partial<Record<keyof Sp, string | undefined>>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, type: sp.type, category: sp.category, loc: sp.loc, status: sp.status, ...o })) if (v) p.set(k, String(v));
    return `/asset/items${p.size ? `?${p}` : ""}`;
  };
  const statusLink = (s?: string) => link({ status: s });
  const chip = (on: boolean) =>
    cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition", on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body");
  const filtered = !!(q || Number(sp.type) || sp.category || sp.loc);
  const live = Object.entries(ASSET_STATUS).filter(([k]) => k !== "disposed");

  return (
    <>
      <PageHeader
        title="Asset register"
        description="Every asset with its own number and where it is. Tick some to move them or print their labels."
        actions={
          may.add && (
            <LinkButton href="/asset/new">
              <PackagePlus className="size-4" /> Add assets
            </LinkButton>
          )
        }
      />

      {/* Summary */}
      <div className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-muted">In service</p>
              <p className="mt-0.5 font-display text-2xl font-semibold text-ink-900">
                <span className="num">{inService.toLocaleString("en-IN")}</span> assets
                {needsCare > 0 ? (
                  <span className="text-base font-medium text-muted">
                    {" "}
                    · <span className="font-semibold text-rose-600">{needsCare}</span> need care
                  </span>
                ) : (
                  <span className="text-base font-medium text-muted"> · all in good shape</span>
                )}
              </p>
            </div>
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-lg shadow-brand-500/30">
              <Boxes className="size-5" />
            </span>
          </div>
          <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-canvas ring-1 ring-inset ring-line">
            {live.map(([k, s]) =>
              countOf[k] ? <span key={k} title={`${s.label}: ${countOf[k]}`} className={TONE_BAR[s.tone]} style={{ width: `${(countOf[k] / Math.max(1, inService)) * 100}%` }} /> : null
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {live.map(([k, s]) => (
              <Link key={k} href={statusLink(k)} className="transition hover:brightness-95">
                <Badge tone={s.tone}>
                  <span className={cn("size-2 rounded-full", TONE_BAR[s.tone])} />
                  <span className="num">{(countOf[k] ?? 0).toLocaleString("en-IN")}</span> {s.label.toLowerCase()}
                </Badge>
              </Link>
            ))}
            <Link href={statusLink("disposed")} className="ml-auto text-xs text-muted hover:text-body">
              {disposed} disposed
            </Link>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line/80 pt-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-saffron-50 text-saffron-700 ring-1 ring-saffron-100">
                <IndianRupee className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="num truncate text-lg font-semibold text-ink-900">{rupees(Math.round(value)) ?? "₹0"}</p>
                <p className="truncate text-xs text-muted">Value at cost, in service</p>
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700 ring-1 ring-sky-100">
                <Layers className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="num truncate text-lg font-semibold text-ink-900">
                  {types.length} kind{types.length === 1 ? "" : "s"}
                </p>
                <p className="truncate text-xs text-muted">
                  in {Object.keys(cats).length} categor{Object.keys(cats).length === 1 ? "y" : "ies"}
                </p>
              </div>
            </div>
          </div>
        </Card>

        <Card className="flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line/80 bg-gradient-to-r from-rose-50/70 via-white to-white px-5 py-3.5">
            <p className="flex items-center gap-2 font-semibold text-ink-900">
              <Wrench className="size-4 text-rose-500" /> Needs attention
            </p>
            <span className="text-[11px] text-muted">damaged or under repair</span>
          </div>
          {attention.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
              <span className="grid size-11 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <ShieldCheck className="size-5" />
              </span>
              <p className="mt-2 text-sm font-semibold text-body">Nothing broken</p>
              <p className="text-xs text-muted">No asset is marked damaged or under repair.</p>
            </div>
          ) : (
            <ul className="flex-1 divide-y divide-line/70">
              {attention.map((a) => {
                const Icon = assetIcon(a.type, a.category);
                const s = ASSET_STATUS[a.status] ?? { label: a.status, tone: "slate" as const };
                return (
                  <li key={a.id}>
                    <Link href={`/asset/items/${a.id}`} className="group flex items-center gap-3 px-5 py-2.5 transition hover:bg-canvas/60">
                      <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl ring-1", categoryTile(a.category))}>
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0 rounded-md bg-ink-900 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-saffron-300">{a.asset_no}</span>
                          <span className="truncate text-sm font-semibold text-body group-hover:text-brand-700">{a.type}</span>
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted">
                          {a.location ? `${a.location}${a.block ? ` · ${a.block}` : ""}` : "In store"}
                        </span>
                      </span>
                      <Badge tone={s.tone} className="shrink-0">
                        {s.label}
                      </Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {needsCare > attention.length && (
            <div className="flex border-t border-line/80 text-sm font-semibold">
              {(["damaged", "repair"] as const).map((k) =>
                countOf[k] ? (
                  <Link key={k} href={statusLink(k)} className="flex flex-1 items-center justify-center gap-1.5 py-2.5 text-brand-700 transition hover:bg-brand-50/50">
                    All {countOf[k]} {ASSET_STATUS[k].label.toLowerCase()} <ArrowRight className="size-3.5" />
                  </Link>
                ) : null
              )}
            </div>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        {/* Status chips */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-line px-4 py-3 sm:px-5">
          {[{ key: undefined, label: "Not disposed", n: inService }, ...Object.entries(ASSET_STATUS).map(([key, s]) => ({ key, label: s.label, n: countOf[key] ?? 0 }))].map((t) => {
            const on = (sp.status ?? undefined) === t.key;
            const tone = t.key ? ASSET_STATUS[t.key].tone : null;
            return (
              <Link key={t.label} href={statusLink(t.key)} className={chip(on)}>
                {tone && <span className={cn("size-2 rounded-full", TONE_BAR[tone])} />}
                {t.label} <span className="num opacity-60">{t.n.toLocaleString("en-IN")}</span>
              </Link>
            );
          })}
        </div>

        {/* Category chips */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-line bg-canvas/40 px-4 py-2.5 sm:px-5">
          <Link href={link({ category: undefined })} className={chip(!sp.category)}>
            All categories
          </Link>
          {Object.entries(cats).map(([code, label]) => {
            const Icon = assetIcon("", code);
            return (
              <Link key={code} href={link({ category: code })} className={chip(sp.category === code)}>
                <Icon className="size-3.5" />
                {label} <span className="num opacity-60">{(catCount[code] ?? 0).toLocaleString("en-IN")}</span>
              </Link>
            );
          })}
        </div>

        {/* Search and the other filters */}
        <form action="/asset/items" className="grid gap-3 border-b border-line p-4 sm:grid-cols-2 sm:px-5 xl:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))_auto]">
          {sp.status && <input type="hidden" name="status" value={sp.status} />}
          {sp.category && <input type="hidden" name="category" value={sp.category} />}
          <div className="relative sm:col-span-2 xl:col-span-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
            <input
              name="q"
              defaultValue={q}
              placeholder="Search number, item or supplier…"
              className="h-11 w-full rounded-xl border border-line-strong bg-white pl-10 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
            />
          </div>
          <Select name="type" defaultValue={sp.type ?? ""} aria-label="Kind of asset">
            <option value="">All kinds</option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
          <LocationSelect options={locations} defaultValue={sp.loc ?? ""} allLabel="All locations" />
          <button className="h-11 rounded-xl bg-ink-900 px-5 text-sm font-semibold text-white transition hover:bg-ink-800 sm:col-span-2 xl:col-span-1">Filter</button>
        </form>
        {filtered && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-brand-50/50 px-4 py-2.5 text-sm text-brand-900 sm:px-5">
            <span>
              <span className="num font-semibold">{paged.total.toLocaleString("en-IN")}</span> asset{paged.total === 1 ? "" : "s"} match these filters
            </span>
            <Link href={sp.status ? `/asset/items?status=${encodeURIComponent(sp.status)}` : "/asset/items"} className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
              <X className="size-3.5" /> Clear filters
            </Link>
          </div>
        )}

        {rows.length === 0 ? (
          <EmptyState icon={<Boxes className="size-6" />} title="No assets match" description="Try clearing a filter, or add new assets." action={may.add && <LinkButton href="/asset/new">Add assets</LinkButton>} />
        ) : (
          <RegisterTable rows={rows} locations={locations} canMove={may.edit} />
        )}
        <Pagination {...paged} path="/asset/items" params={sp} noun={["asset", "assets"]} />
      </Card>
    </>
  );
}
