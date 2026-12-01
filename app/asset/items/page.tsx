import type { Metadata } from "next";
import Link from "next/link";
import { Boxes, PackagePlus, Search } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { query } from "@/lib/db";
import { ASSET_STATUS, LOCATION_SQL, locationOptions, parseLoc } from "@/lib/assets";
import { masterLabels } from "@/lib/masters";
import { paginate } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Pagination } from "@/components/ui/pagination";
import { LocationSelect } from "@/components/assets/location-select";
import { RegisterTable, type RegisterRow } from "./register-table";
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

  const [paged, types, cats, locations, counts] = await Promise.all([
    paginate<Omit<RegisterRow, "statusLabel" | "statusTone">>(
      `SELECT a.id, a.asset_no, t.name AS type, t.category, ${LOCATION_SQL} AS location, IF(r.id IS NULL, NULL, b.name) AS block, a.status, a.purchase_date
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
    query<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM assets GROUP BY status"),
  ]);
  const rows: RegisterRow[] = paged.rows.map((r) => ({
    ...r,
    category: cats[r.category] ?? r.category,
    statusLabel: ASSET_STATUS[r.status]?.label ?? r.status,
    statusTone: ASSET_STATUS[r.status]?.tone ?? "slate",
  }));
  const countOf = Object.fromEntries(counts.map((c) => [c.status, Number(c.n)]));
  const statusLink = (s?: string) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, type: sp.type, category: sp.category, loc: sp.loc, status: s })) if (v) p.set(k, String(v));
    return `/asset/items${p.size ? `?${p}` : ""}`;
  };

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
      <Card className="overflow-hidden">
        <div className="flex flex-wrap gap-1.5 border-b border-line px-4 pt-4 sm:px-5">
          {[{ key: undefined, label: "Not disposed" }, ...Object.entries(ASSET_STATUS).map(([key, s]) => ({ key, label: s.label }))].map((t) => (
            <Link
              key={t.label}
              href={statusLink(t.key)}
              className={cn(
                "-mb-px rounded-t-xl border-b-2 px-3.5 py-2 text-[13px] font-semibold transition",
                (sp.status ?? undefined) === t.key ? "border-brand-600 text-brand-700" : "border-transparent text-muted hover:text-body"
              )}
            >
              {t.label}
              {t.key && <span className="ml-1.5 rounded-full bg-canvas px-1.5 text-[11px] text-muted">{countOf[t.key] ?? 0}</span>}
            </Link>
          ))}
        </div>
        <form action="/asset/items" className="grid gap-3 border-b border-line p-4 sm:grid-cols-2 sm:px-5 xl:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_auto]">
          {sp.status && <input type="hidden" name="status" value={sp.status} />}
          <div className="relative">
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
          <Select name="category" defaultValue={sp.category ?? ""} aria-label="Category">
            <option value="">All categories</option>
            {Object.entries(cats).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </Select>
          <LocationSelect options={locations} defaultValue={sp.loc ?? ""} allLabel="All locations" />
          <button className="h-11 rounded-xl bg-ink-900 px-5 text-sm font-semibold text-white transition hover:bg-ink-800">Filter</button>
        </form>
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
