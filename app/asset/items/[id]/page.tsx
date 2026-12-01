import { COMPLAINT_STATUS, type ComplaintStatus } from "@/lib/complaints";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  ArrowRightLeft,
  Boxes,
  CalendarDays,
  ChevronRight,
  Clock,
  FileText,
  IndianRupee,
  Layers,
  MapPin,
  MessageSquareWarning,
  PackagePlus,
  Pencil,
  ShieldCheck,
  Store,
  Tags,
  UserRound,
  Warehouse,
  Wrench,
} from "lucide-react";
import QRCode from "qrcode";
import { requirePage } from "@/lib/rbac";
import { query, queryOne } from "@/lib/db";
import { ASSET_STATUS, LOCATION_SQL, locationOptions, locKey } from "@/lib/assets";
import { masterLabels } from "@/lib/masters";
import { cn, formatDate, today } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DetailsForm, MoveForm, StatusForm } from "./asset-forms";
import { perms } from "@/lib/rbac";
import { ReadOnly } from "@/components/ui/read-only";
import { ageText, assetIcon, daysBetween, rupees, STATUS_HERO } from "../asset-meta";

export const metadata: Metadata = { title: "Asset" };

const WHEN: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" };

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
  const category = cats[a.category] ?? a.category;
  const Icon = assetIcon(a.type, a.category);
  const now = today();
  const age = ageText(a.purchase_date, now);
  const agoText = (d: string) => {
    const n = daysBetween(d, now);
    return n <= 0 ? "today" : n === 1 ? "yesterday" : `${ageText(d, now)} ago`;
  };
  const warrantyLeft = a.warranty_until ? daysBetween(now, a.warranty_until) : null;
  const where = a.location ? `${a.location}${a.block ? ` · ${a.block}${a.floor ? `, ${a.floor}` : ""}` : ""}` : null;
  const openComplaints = complaints.filter((c) => ["submitted", "in_review", "assigned", "in_progress"].includes(c.status)).length;

  // Details, two to a row on wider screens
  const details: { icon: React.ComponentType<{ className?: string }>; label: string; value: React.ReactNode; wide?: boolean }[] = [
    { icon: Icon, label: "Kind", value: a.type },
    { icon: Layers, label: "Category", value: category },
    {
      icon: MapPin,
      label: "Location",
      value: a.location ? (
        <Link href={`/asset/locations/${locKey(a.room_id, a.place_id)}`} className="font-semibold text-brand-700 hover:underline">
          {where}
        </Link>
      ) : (
        <span className="text-muted">In store (not assigned)</span>
      ),
    },
    {
      icon: CalendarDays,
      label: "Purchase date",
      value: a.purchase_date ? (
        <>
          {formatDate(a.purchase_date)}
          {age && <span className="text-muted"> · {age} old</span>}
        </>
      ) : null,
    },
    { icon: IndianRupee, label: "Cost", value: rupees(a.cost) },
    { icon: Store, label: "Supplier", value: a.supplier },
    {
      icon: ShieldCheck,
      label: "Warranty until",
      value: a.warranty_until ? (
        <span className="flex flex-wrap items-center gap-2">
          {formatDate(a.warranty_until)}
          {warrantyLeft !== null &&
            (warrantyLeft < 0 ? (
              <Badge tone="slate">Ended</Badge>
            ) : (
              <Badge tone={warrantyLeft <= 60 ? "amber" : "green"}>{warrantyLeft === 0 ? "Ends today" : `${ageText(now, a.warranty_until)} left`}</Badge>
            ))}
        </span>
      ) : null,
    },
    {
      icon: UserRound,
      label: "Added",
      value: `${formatDate(a.created_at)}${a.created_by ? ` by ${a.created_by}` : ""}`,
    },
    ...(a.notes ? [{ icon: FileText, label: "Notes", value: <span className="whitespace-pre-line">{a.notes}</span>, wide: true }] : []),
  ];

  return (
    <>
      <nav className="mb-4 flex flex-wrap items-center gap-1 text-xs font-semibold text-muted">
        <Link href="/asset/items" className="rounded-full bg-white px-2.5 py-1 text-brand-700 shadow-sm ring-1 ring-line transition hover:ring-brand-200">
          Asset register
        </Link>
        <ChevronRight className="size-3" />
        <span className="px-1 font-mono text-body">{a.asset_no}</span>
      </nav>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:grid-rows-[auto_auto_1fr] xl:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Header */}
        <section
          className={cn(
            "relative min-w-0 overflow-clip rounded-[22px] bg-gradient-to-br p-5 text-white shadow-[0_24px_48px_-24px] shadow-ink-900/50 sm:p-6 lg:col-start-1 lg:row-start-1",
            STATUS_HERO[a.status] ?? STATUS_HERO.disposed
          )}
        >
          <div className="grain absolute inset-0 opacity-60" aria-hidden />
          <div className="absolute -right-10 -top-10 size-40 rounded-full bg-white/10 blur-2xl" aria-hidden />
          <div className="relative flex items-start gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-[20px] bg-white/15 ring-1 ring-white/25">
              <Icon className="size-7" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="inline-block rounded-lg bg-ink-950/60 px-2.5 py-1 font-mono text-[15px] font-semibold text-saffron-300 ring-1 ring-white/10">{a.asset_no}</p>
              <h1 className="mt-1.5 break-words font-display text-[1.5rem] font-semibold leading-snug sm:text-[1.75rem]">{a.type}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-ink-900">{st.label}</span>
                <span className="rounded-full bg-black/15 px-2.5 py-1 text-[11px] font-semibold ring-1 ring-white/15">{category}</span>
                {age && <span className="px-1 text-[12px] text-white/75">Bought {age === "not yet" ? "recently" : `${age} ago`}</span>}
              </div>
            </div>
            <div
              className="hidden size-24 shrink-0 place-items-center rounded-2xl bg-white p-2 shadow-lg ring-1 ring-white/30 sm:grid [&>svg]:size-full"
              dangerouslySetInnerHTML={{ __html: qr }}
              aria-label={`QR code for ${a.asset_no}`}
              role="img"
            />
          </div>

          <div className="relative mt-4 flex items-center gap-3 rounded-2xl bg-white/12 p-3.5 ring-1 ring-white/15">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/15">{a.location ? <MapPin className="size-4" /> : <Warehouse className="size-4" />}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/60">Where it is</p>
              {a.location ? (
                <Link href={`/asset/locations/${locKey(a.room_id, a.place_id)}`} className="block truncate text-[15px] font-semibold hover:underline">
                  {where}
                </Link>
              ) : (
                <p className="truncate text-[15px] font-semibold">In store (not assigned)</p>
              )}
            </div>
          </div>

          <div className="relative mt-4 flex flex-wrap gap-2">
            <Link
              href={`/asset/labels?ids=${a.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3 text-sm font-semibold text-ink-900 shadow-sm transition hover:bg-white/90"
            >
              <Tags className="size-4" /> Print label
            </Link>
            {may.add && (
              <Link
                href={`/asset/new?loc=${locKey(a.room_id, a.place_id)}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-sm font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/25"
              >
                <PackagePlus className="size-4" /> Add more here
              </Link>
            )}
          </div>
        </section>

        {/* Details */}
        <Card className="min-w-0 overflow-hidden lg:col-start-1 lg:row-start-2">
          <CardHeader title="Details" description="Purchase and warranty" />
          <dl className="grid gap-px bg-line/70 sm:grid-cols-2">
            {details.map((d, i) => (
              <div
                key={d.label}
                className={cn("flex min-w-0 items-start gap-3 bg-white px-5 py-3.5", (d.wide || (i === details.length - 1 && details.length % 2 === 1)) && "sm:col-span-2")}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-canvas text-muted ring-1 ring-line">
                  <d.icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-muted">{d.label}</dt>
                  <dd className="mt-0.5 break-words text-sm font-medium text-body">{d.value || <span className="text-muted">—</span>}</dd>
                </div>
              </div>
            ))}
          </dl>
          <details className="group border-t border-line/80">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-semibold text-brand-700 transition hover:bg-brand-50/40 [&::-webkit-details-marker]:hidden">
              <Pencil className="size-4" />
              Edit purchase details
              <span className="ml-auto text-xs font-normal text-muted">if something was entered wrongly</span>
              <ChevronRight className="size-4 shrink-0 text-muted transition group-open:rotate-90" />
            </summary>
            <div className="border-t border-line/80 bg-canvas/30 p-5">
              <ReadOnly when={!may.edit}>
                <DetailsForm id={a.id} values={a} />
              </ReadOnly>
            </div>
          </details>
        </Card>

        {/* Side: actions and complaints */}
        <aside className="min-w-0 space-y-6 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:self-start">
          <Card className={cn("overflow-hidden", may.edit && "ring-2 ring-brand-100")}>
            <CardHeader title="Move or assign" description="Send it to a room, a place or the store" />
            <div className="p-4">
              <ReadOnly when={!may.edit}>
                <MoveForm id={a.id} locations={locations} current={locKey(a.room_id, a.place_id)} />
              </ReadOnly>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader
              title="Condition"
              action={
                <Badge tone={st.tone} dot>
                  {st.label}
                </Badge>
              }
            />
            <div className="p-4">
              <ReadOnly when={!may.edit}>
                <StatusForm id={a.id} status={a.status} options={statusOptions} />
              </ReadOnly>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader
              title="Complaints about it"
              description={complaints.length ? `${complaints.length} reported${openComplaints ? ` · ${openComplaints} open` : ""}` : "Reported by students in this room"}
            />
            {complaints.length === 0 ? (
              <div className="flex items-center gap-3 px-5 py-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                  <Wrench className="size-4" />
                </span>
                <p className="text-sm text-muted">No complaints so far.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line/80">
                {complaints.map((c) => {
                  const cs = COMPLAINT_STATUS[c.status as ComplaintStatus];
                  const body = (
                    <>
                      <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-canvas text-muted ring-1 ring-line">
                        <MessageSquareWarning className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-body group-hover:text-brand-700">{c.title}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
                          <span className="font-mono">{c.ticket_no}</span>
                          <span aria-hidden>·</span>
                          <span>{formatDate(c.created_at)}</span>
                        </span>
                        <Badge tone={cs?.tone ?? "slate"} className="mt-1.5">
                          {cs?.label ?? c.status}
                        </Badge>
                      </span>
                    </>
                  );
                  return (
                    <li key={c.id}>
                      {session.role === "admin" ? (
                        <Link href={`/admin/complaints/${c.id}`} className="group flex items-start gap-3 px-5 py-3 transition hover:bg-canvas/60">
                          {body}
                          <ArrowRight className="mt-2 size-3.5 shrink-0 text-muted" />
                        </Link>
                      ) : (
                        <div className="flex items-start gap-3 px-5 py-3">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Link href="/asset/items" className="flex items-center justify-center gap-2 text-sm font-semibold text-brand-700 hover:underline">
            <Boxes className="size-4" /> Back to the register
          </Link>
        </aside>

        {/* History */}
        <Card className="min-w-0 overflow-hidden lg:col-start-1 lg:row-start-3">
          <CardHeader title="History" description={`Where it has been and every change · ${history.length} event${history.length === 1 ? "" : "s"}, newest first`} />
          {history.length === 0 ? (
            <p className="flex items-center gap-2 px-5 py-4 text-sm text-muted">
              <Clock className="size-4" /> Nothing recorded yet.
            </p>
          ) : (
            <ol className="p-5">
              {history.map((h, i) => {
                const to = ASSET_STATUS[h.to_status ?? ""];
                const from = ASSET_STATUS[h.from_status ?? ""];
                const dot =
                  h.action === "added"
                    ? "bg-emerald-100 text-emerald-700 ring-4 ring-emerald-50"
                    : h.action === "moved"
                      ? "bg-sky-100 text-sky-700 ring-4 ring-sky-50"
                      : h.to_status === "damaged"
                        ? "bg-rose-100 text-rose-700 ring-4 ring-rose-50"
                        : "bg-amber-100 text-amber-700 ring-4 ring-amber-50";
                return (
                  <li key={h.id} className="relative flex gap-3 pb-5 last:pb-0">
                    {i < history.length - 1 && <span className="absolute left-[17px] top-9 h-[calc(100%-30px)] w-0.5 rounded-full bg-brand-100" aria-hidden />}
                    <span className={cn("relative z-[1] grid size-9 shrink-0 place-items-center rounded-full", dot)}>
                      {h.action === "added" ? <PackagePlus className="size-4" /> : h.action === "moved" ? <ArrowRightLeft className="size-4" /> : <ShieldCheck className="size-4" />}
                    </span>
                    <div className="min-w-0 flex-1 pt-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <p className="min-w-0 break-words text-sm font-semibold text-ink-900">
                          {h.action === "added" && <>Added to {h.to_loc ?? "the store"}</>}
                          {h.action === "moved" && <>Moved to {h.to_loc ?? "the store"}</>}
                          {h.action === "status" && <>Marked {to?.label ?? h.to_status}</>}
                        </p>
                        <p className="shrink-0 text-[11.5px] text-muted">{agoText(h.moved_at)}</p>
                      </div>
                      {h.action === "moved" && (
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="rounded-md bg-canvas px-2 py-0.5 font-medium text-muted ring-1 ring-line">{h.from_loc ?? "Store"}</span>
                          <ArrowRight className="size-3.5 text-muted" />
                          <span className="rounded-md bg-sky-50 px-2 py-0.5 font-semibold text-sky-700 ring-1 ring-sky-100">{h.to_loc ?? "Store"}</span>
                        </p>
                      )}
                      {h.action === "status" && (
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                          <Badge tone={from?.tone ?? "slate"}>{from?.label ?? h.from_status ?? "—"}</Badge>
                          <ArrowRight className="size-3.5 text-muted" />
                          <Badge tone={to?.tone ?? "slate"} dot>
                            {to?.label ?? h.to_status ?? "—"}
                          </Badge>
                        </p>
                      )}
                      <p className="mt-1 text-xs text-muted">
                        {formatDate(h.moved_at, WHEN)}
                        {h.by ? ` · by ${h.by}` : ""}
                      </p>
                      {h.note && <p className="mt-1.5 whitespace-pre-line break-words rounded-xl bg-canvas px-3 py-2 text-[13px] text-body ring-1 ring-line/70">{h.note}</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}
