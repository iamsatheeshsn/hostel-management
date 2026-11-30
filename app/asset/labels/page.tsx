import type { Metadata } from "next";
import { Tags } from "lucide-react";
import QRCode from "qrcode";
import { requireRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { query } from "@/lib/db";
import { LOCATION_SQL, locationOptions, parseLoc } from "@/lib/assets";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Select } from "@/components/ui/form";
import { LocationSelect } from "@/components/assets/location-select";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Asset labels" };

const MAX = 400;

/** Printable sheet of asset tags: each with a QR code of the asset number. */
export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ ids?: string; loc?: string; type?: string; first?: string; last?: string }> }) {
  await requireRole("asset", "admin");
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

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title="Print labels"
          description="Stick a tag on each asset. Scanning the QR code shows its number."
          crumbs={[{ label: "Assets", href: "/asset" }, { label: "Labels" }]}
          actions={labels.length > 0 ? <PrintButton count={labels.length} /> : undefined}
        />
        <Card className="mb-6 p-4">
          <form action="/asset/labels" className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <Select name="type" defaultValue={sp.type ?? ""} aria-label="Kind of asset">
              <option value="">All kinds</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
            <LocationSelect options={locations} defaultValue={sp.loc ?? ""} allLabel="All locations" />
            <button className="h-11 rounded-xl bg-ink-900 px-5 text-sm font-semibold text-white">Show labels</button>
          </form>
          {items.length === MAX && <p className="mt-2 text-xs text-muted">Showing the first {MAX}. Narrow it down to print the rest.</p>}
        </Card>
      </div>

      {!chosen ? (
        <Card className="print:hidden">
          <EmptyState icon={<Tags className="size-6" />} title="Choose which labels to print" description="Pick a kind of asset or a location above, or tick assets in the register and choose Print labels." />
        </Card>
      ) : labels.length === 0 ? (
        <Card className="print:hidden">
          <EmptyState icon={<Tags className="size-6" />} title="No assets match" />
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 print:grid-cols-3 print:gap-2">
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
      )}
    </>
  );
}
