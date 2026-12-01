import type { Metadata } from "next";
import Link from "next/link";
import { Filter, ListChecks, PackagePlus, Printer, Tags, X } from "lucide-react";
import QRCode from "qrcode";
import { requirePage } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { query } from "@/lib/db";
import { LOCATION_SQL, locationOptions, parseLoc } from "@/lib/assets";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Field, Select } from "@/components/ui/form";
import { buttonClass } from "@/components/ui/button";
import { LocationSelect } from "@/components/assets/location-select";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Asset labels" };

const MAX = 400;

/** Printable sheet of asset tags: each with a QR code of the asset number. */
export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ ids?: string; loc?: string; type?: string; first?: string; last?: string }> }) {
  await requirePage("assets");
  const sp = await searchParams;
  const where: string[] = ["a.status <> 'disposed'"];
  const params: (string | number)[] = [];
  const ids = (sp.ids ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (ids.length) {
    where.push(`a.id IN (${ids.map(() => "?").join(",")})`);
    params.push(...ids);
  }
  if (Number(sp.first)) {
    // A batch just added: from its first id up to its last number
    where.push("a.id >= ?");
    params.push(Number(sp.first));
    if (sp.last) {
      where.push("a.asset_type_id = (SELECT asset_type_id FROM assets WHERE id = ?) AND a.asset_no <= ?");
      params.push(Number(sp.first), sp.last);
    }
  }
  const loc = parseLoc(sp.loc);
  if (loc) {
    if (loc.roomId) where.push("a.room_id = ?"), params.push(loc.roomId);
    else if (loc.placeId) where.push("a.place_id = ?"), params.push(loc.placeId);
    else where.push("a.room_id IS NULL AND a.place_id IS NULL");
  }
  if (Number(sp.type)) {
    where.push("a.asset_type_id = ?");
    params.push(Number(sp.type));
  }
  const chosen = ids.length > 0 || Number(sp.first) > 0 || !!loc || Number(sp.type) > 0;

  const [settings, types, locations, items] = await Promise.all([
    getSettings(),
    query<{ id: number; name: string }>("SELECT id, name FROM asset_types WHERE is_active = 1 ORDER BY name"),
    locationOptions(),
    chosen
      ? query<{ id: number; asset_no: string; type: string; location: string | null }>(
          `SELECT a.id, a.asset_no, t.name AS type, ${LOCATION_SQL} AS location FROM assets a JOIN asset_types t ON t.id = a.asset_type_id
             LEFT JOIN rooms r ON r.id = a.room_id LEFT JOIN blocks b ON b.id = r.block_id LEFT JOIN places pl ON pl.id = a.place_id
            WHERE ${where.join(" AND ")} ORDER BY a.asset_no LIMIT ${MAX}`,
          params
        )
      : Promise.resolve([]),
  ]);
  const labels = await Promise.all(
    items.map(async (i) => ({ ...i, svg: await QRCode.toString(i.asset_no, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } }) }))
  );
  const college = settings.college_name || "College Hostel";

  // On-screen summary only: how many labels of each kind are on the sheet
  const byType = new Map<string, number>();
  labels.forEach((l) => byType.set(l.type, (byType.get(l.type) ?? 0) + 1));
  const kinds = [...byType.entries()].sort((a, b) => b[1] - a[1]);
  const capped = items.length === MAX;

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title="Print labels"
          description="Stick a tag on each asset. Scanning the QR code shows its number."
          crumbs={[{ label: "Assets", href: "/asset" }, { label: "Labels" }]}
          actions={labels.length > 0 ? <PrintButton count={labels.length} size="lg" /> : undefined}
        />

        {/* Which labels */}
        <Card className="mb-6 overflow-hidden">
          <CardHeader
            title="Which labels?"
            description="Pick a kind of asset and a location, or tick assets in the register and choose Print labels."
            action={
              chosen ? (
                <Link href="/asset/labels" className={buttonClass("ghost", "sm")}>
                  <X className="size-3.5" /> Clear
                </Link>
              ) : undefined
            }
          />
          {(ids.length > 0 || Number(sp.first) > 0) && (
            <div className="flex flex-wrap items-center gap-2 border-b border-line bg-saffron-50/60 px-4 py-2.5 text-xs sm:px-5">
              <span className="font-semibold text-muted">Showing</span>
              {ids.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 font-semibold text-body ring-1 ring-line">
                  <ListChecks className="size-3.5 text-brand-600" /> {ids.length} asset{ids.length === 1 ? "" : "s"} ticked in the register
                </span>
              )}
              {Number(sp.first) > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 font-semibold text-body ring-1 ring-line">
                  <PackagePlus className="size-3.5 text-brand-600" /> The batch just added{sp.last ? <span className="font-mono">, up to {sp.last}</span> : null}
                </span>
              )}
              <span className="text-muted">· choosing below starts a new selection</span>
            </div>
          )}
          <form action="/asset/labels" className="grid items-end gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:p-5">
            <Field label="Kind of asset" htmlFor="type">
              <Select id="type" name="type" defaultValue={sp.type ?? ""}>
                <option value="">All kinds</option>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Location" htmlFor="loc">
              <LocationSelect options={locations} defaultValue={sp.loc ?? ""} allLabel="All locations" />
            </Field>
            <button className={buttonClass("dark", "md", "h-11 px-5")}>
              <Filter className="size-4" /> Show labels
            </button>
          </form>
          {chosen && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas/50 px-4 py-3 sm:px-5">
              <p className="text-sm text-muted">
                <b className="num text-base font-semibold text-ink-900">{labels.length}</b> label{labels.length === 1 ? "" : "s"} ready
                {capped && <span className="ml-1 font-semibold text-amber-700">· showing the first {MAX}. Narrow it down to print the rest.</span>}
              </p>
              {labels.length > 0 && <PrintButton count={labels.length} size="sm" />}
            </div>
          )}
        </Card>
      </div>

      {!chosen ? (
        <Card className="print:hidden">
          <EmptyState icon={<Tags className="size-6" />} title="Choose which labels to print" description="Pick a kind of asset or a location above, or tick assets in the register and choose Print labels." />
        </Card>
      ) : labels.length === 0 ? (
        <Card className="print:hidden">
          <EmptyState icon={<Tags className="size-6" />} title="No assets match" description="Try another kind or location, or clear the selection." />
        </Card>
      ) : (
        // The sheet: on screen a paper-like preview; on paper only the labels grid is printed, exactly as before
        <div className="overflow-hidden rounded-[22px] border border-line/80 bg-white shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)] print:overflow-visible print:rounded-none print:border-0 print:bg-transparent">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-gradient-to-r from-brand-50/80 via-white to-saffron-50/50 px-4 py-3.5 print:hidden sm:px-5">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[15px] font-semibold text-ink-900">
                <Printer className="size-4 text-brand-600" /> Sheet preview
              </p>
              <p className="text-[13px] text-muted">Printed 3 across on A4 (landscape), with a thin black border to cut along.</p>
            </div>
            {kinds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {kinds.slice(0, 5).map(([name, count]) => (
                  <span key={name} className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs text-body ring-1 ring-line">
                    {name} <b className="num font-semibold text-ink-900">{count}</b>
                  </span>
                ))}
                {kinds.length > 5 && <span className="px-1 py-1 text-xs text-muted">+{kinds.length - 5} more kinds</span>}
              </div>
            )}
          </div>
          <div className="bg-canvas/40 p-3 sm:p-5 print:bg-transparent print:p-0">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-2">
              {labels.map((l) => (
                <div key={l.id} className="flex break-inside-avoid items-center gap-3 rounded-xl border-2 border-dashed border-line-strong bg-white p-3 print:rounded-md print:border print:border-black">
                  <div className="size-20 shrink-0 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: l.svg }} />
                  <div className="min-w-0">
                    <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-muted print:text-black">{college}</p>
                    <p className="font-mono text-base font-bold text-ink-900 print:text-black">{l.asset_no}</p>
                    <p className="truncate text-xs text-body">{l.type}</p>
                    <p className="truncate text-[11px] text-muted print:text-black">{l.location ?? "Store"}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          {labels.length > 6 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 print:hidden sm:px-5">
              <p className="text-sm text-muted">
                <b className="num font-semibold text-ink-900">{labels.length}</b> label{labels.length === 1 ? "" : "s"} on this sheet
              </p>
              <PrintButton count={labels.length} />
            </div>
          )}
        </div>
      )}
    </>
  );
}
