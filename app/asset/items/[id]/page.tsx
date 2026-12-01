import { COMPLAINT_STATUS, type ComplaintStatus } from "@/lib/complaints";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Boxes, MapPin, PackagePlus, ShieldCheck, Tags, Wrench } from "lucide-react";
import QRCode from "qrcode";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { ASSET_STATUS, LOCATION_SQL, locationOptions, locKey } from "@/lib/assets";
import { masterLabels } from "@/lib/masters";
import { formatDate } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { DefinitionList, PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { DetailsForm, MoveForm, StatusForm } from "./asset-forms";
import { perms } from "@/lib/rbac";
import { ReadOnly } from "@/components/ui/read-only";

export const metadata: Metadata = { title: "Asset" };

const money = (n: number | null) => (n === null ? null : `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);

export default async function AssetDetail({ params }: { params: Promise<{ id: string }> }) {
  const { session } = await requirePage("assets");
  const may = await perms("assets");
  const id = Number((await params).id);
  const a = await queryOne<{
    id: number;
    asset_no: string;
    type: string;
    type_id: number;
    category: string;
    status: string;
    room_id: number | null;
    place_id: number | null;
    location: string | null;
    block: string | null;
    floor: string | null;
    purchase_date: string | null;
    cost: number | null;
    supplier: string | null;
    warranty_until: string | null;
    notes: string | null;
    created_at: string;
    created_by: string | null;
  }>(
    `SELECT a.id, a.asset_no, t.name AS type, t.id AS type_id, t.category, a.status, a.room_id, a.place_id, ${LOCATION_SQL} AS location,
            IF(r.id IS NULL, NULL, b.name) AS block, f.name AS floor, a.purchase_date, a.cost, a.supplier, a.warranty_until, a.notes, a.created_at, u.name AS created_by
       FROM assets a JOIN asset_types t ON t.id = a.asset_type_id
       LEFT JOIN rooms r ON r.id = a.room_id LEFT JOIN blocks b ON b.id = r.block_id LEFT JOIN floors f ON f.id = r.floor_id
       LEFT JOIN places pl ON pl.id = a.place_id LEFT JOIN users u ON u.id = a.created_by
      WHERE a.id = ?`,
    [id]
  );
  if (!a) notFound();

  const [history, complaints, locations, cats, qr] = await Promise.all([
    query<{ id: number; action: string; from_loc: string | null; to_loc: string | null; from_status: string | null; to_status: string | null; note: string | null; moved_at: string; by: string | null }>(
      `SELECT m.id, m.action,
              COALESCE(fp.name, IF(fr.id IS NULL, NULL, CONCAT('Room ', fr.room_number))) AS from_loc,
              COALESCE(tp.name, IF(tr.id IS NULL, NULL, CONCAT('Room ', tr.room_number))) AS to_loc,
              m.from_status, m.to_status, m.note, m.moved_at, u.name AS \`by\`
         FROM asset_moves m
         LEFT JOIN rooms fr ON fr.id = m.from_room_id LEFT JOIN places fp ON fp.id = m.from_place_id
         LEFT JOIN rooms tr ON tr.id = m.to_room_id LEFT JOIN places tp ON tp.id = m.to_place_id
         LEFT JOIN users u ON u.id = m.moved_by
        WHERE m.asset_id = ? ORDER BY m.moved_at DESC, m.id DESC`,
      [id]
    ),
    query<{ id: number; ticket_no: string; title: string; status: string; created_at: string }>("SELECT id, ticket_no, title, status, created_at FROM complaints WHERE asset_id = ? ORDER BY id DESC LIMIT 10", [id]),
    locationOptions(),
    masterLabels("asset_category"),
    QRCode.toString(a.asset_no, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#111a2e", light: "#ffffff" } }),
  ]);
  const st = ASSET_STATUS[a.status] ?? { label: a.status, tone: "slate" as const };
  const statusOptions = Object.entries(ASSET_STATUS).map(([value, s]) => ({ value, label: s.label }));

  return (
    <>
      <PageHeader
        title={a.asset_no}
        description={`${a.type} · ${cats[a.category] ?? a.category}`}
        crumbs={[{ label: "Asset register", href: "/asset/items" }, { label: a.asset_no }]}
        actions={
          <>
            <Badge tone={st.tone} dot>
              {st.label}
            </Badge>
            <LinkButton href={`/asset/labels?ids=${a.id}`} variant="secondary">
              <Tags className="size-4" /> Print label
            </LinkButton>
            {may.add && (
              <LinkButton href={`/asset/new?loc=${locKey(a.room_id, a.place_id)}`} variant="secondary">
                <PackagePlus className="size-4" /> Add more here
              </LinkButton>
            )}
          </>
        }
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
              <div className="grid size-32 shrink-0 place-items-center rounded-2xl bg-white p-3 ring-1 ring-line [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} aria-label={`QR code for ${a.asset_no}`} role="img" />
              <div className="min-w-0 flex-1">
                <p className="inline-block rounded-lg bg-ink-900 px-3 py-1 font-mono text-lg font-semibold text-saffron-300">{a.asset_no}</p>
                <p className="mt-2 font-display text-2xl font-semibold text-ink-900">{a.type}</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                  <MapPin className="size-4 text-brand-600" />
                  {a.location ? (
                    <Link href={`/asset/locations/${locKey(a.room_id, a.place_id)}`} className="font-semibold text-brand-700 hover:underline">
                      {a.location}
                      {a.block ? ` · ${a.block}${a.floor ? `, ${a.floor}` : ""}` : ""}
                    </Link>
                  ) : (
                    "In store (not assigned)"
                  )}
                </p>
              </div>
            </div>
            <div className="border-t border-line p-5">
              <DefinitionList
                items={[
                  ["Category", cats[a.category] ?? a.category],
                  ["Purchase date", a.purchase_date ? formatDate(a.purchase_date) : null],
                  ["Cost", money(a.cost)],
                  ["Supplier", a.supplier],
                  ["Warranty until", a.warranty_until ? formatDate(a.warranty_until) : null],
                  ["Added", `${formatDate(a.created_at)}${a.created_by ? ` by ${a.created_by}` : ""}`],
                  ["Notes", a.notes],
                ]}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title="History" description="Where it has been and every change" />
            <ol className="relative space-y-0 p-5">
              {history.map((h, i) => (
                <li key={h.id} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < history.length - 1 && <span className="absolute left-[15px] top-8 h-[calc(100%-24px)] w-0.5 bg-line" aria-hidden />}
                  <span className={`relative z-[1] grid size-8 shrink-0 place-items-center rounded-full text-white ${h.action === "added" ? "bg-emerald-500" : h.action === "moved" ? "bg-sky-500" : "bg-amber-500"}`}>
                    {h.action === "added" ? <PackagePlus className="size-4" /> : h.action === "moved" ? <ArrowRight className="size-4" /> : <ShieldCheck className="size-4" />}
                  </span>
                  <div className="min-w-0 pt-1 text-sm">
                    <p className="font-medium text-body">
                      {h.action === "added" && <>Added to {h.to_loc ?? "the store"}</>}
                      {h.action === "moved" && (
                        <>
                          Moved from {h.from_loc ?? "the store"} to <b>{h.to_loc ?? "the store"}</b>
                        </>
                      )}
                      {h.action === "status" && (
                        <>
                          Marked <b>{ASSET_STATUS[h.to_status ?? ""]?.label ?? h.to_status}</b> (was {ASSET_STATUS[h.from_status ?? ""]?.label ?? h.from_status})
                        </>
                      )}
                    </p>
                    {h.note && <p className="text-muted">{h.note}</p>}
                    <p className="text-xs text-muted">
                      {formatDate(h.moved_at, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
                      {h.by ? ` · ${h.by}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <Card>
            <CardHeader title="Purchase details" description="Edit if something was entered wrongly" />
            <div className="p-5">
              <ReadOnly when={!may.edit}>
                <DetailsForm id={a.id} values={a} />
              </ReadOnly>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Move or assign" />
            <div className="p-5">
              <ReadOnly when={!may.edit}>
                <MoveForm id={a.id} locations={locations} current={locKey(a.room_id, a.place_id)} />
              </ReadOnly>
            </div>
          </Card>
          <Card>
            <CardHeader title="Condition" />
            <div className="p-5">
              <ReadOnly when={!may.edit}>
                <StatusForm id={a.id} status={a.status} options={statusOptions} />
              </ReadOnly>
            </div>
          </Card>
          <Card>
            <CardHeader title="Complaints about it" description="Reported by students in this room" />
            {complaints.length === 0 ? (
              <p className="flex items-center gap-2 px-5 py-4 text-sm text-muted">
                <Wrench className="size-4" /> No complaints so far.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {complaints.map((c) => (
                  <li key={c.id} className="px-5 py-3 text-sm">
                    {session.role === "admin" ? (
                      <Link href={`/admin/complaints/${c.id}`} className="font-semibold text-brand-700 hover:underline">
                        {c.ticket_no} · {c.title}
                      </Link>
                    ) : (
                      <span className="font-semibold text-body">
                        {c.ticket_no} · {c.title}
                      </span>
                    )}
                    <span className="block text-xs text-muted">
                      {formatDate(c.created_at)} · {COMPLAINT_STATUS[c.status as ComplaintStatus]?.label ?? c.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Link href="/asset/items" className="flex items-center justify-center gap-2 text-sm font-semibold text-brand-700 hover:underline">
            <Boxes className="size-4" /> Back to the register
          </Link>
        </div>
      </div>
    </>
  );
}
