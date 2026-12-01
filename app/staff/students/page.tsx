import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, DoorOpen, Eye, Phone, Plane, Search, Users } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { queryOne } from "@/lib/db";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Badge, STUDENT_STATUS } from "@/components/ui/badge";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { StudentPhoto } from "@/components/student-photo";

export const metadata: Metadata = { title: "Students" };

const PAGE_SIZE = 20;
const TABS = [
  { key: "all", label: "All residents" },
  { key: "out", label: "Outside now" },
  { key: "leave", label: "On leave" },
  { key: "noroom", label: "Without room" },
] as const;

type Row = {
  id: number;
  full_name: string;
  reg_no: string;
  course: string | null;
  year_of_study: number | null;
  mobile: string;
  status: string;
  photo_v: number | null;
  out_since: string | null;
  room_number: string | null;
  bed_no: number | null;
  block_code: string | null;
  parent_mobile: string | null;
};

type Summary = { residents: number; out_now: number; on_leave: number; no_room: number };

/** Shared column layout: one row of four on wider screens, two short rows on phones. */
const GRID = "grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_7rem]";

export default async function StaffStudents({ searchParams }: { searchParams: Promise<{ q?: string; tab?: string; page?: string }> }) {
  await requirePage("students");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const tab = TABS.some((t) => t.key === sp.tab) ? sp.tab! : "all";

  // Staff see current residents only (active or on leave), as before
  const where = ["s.status IN ('active','on_leave')"];
  const params: string[] = [];
  if (tab === "out") where.push("s.out_since IS NOT NULL");
  if (tab === "leave") where.push("s.status = 'on_leave'");
  if (tab === "noroom") where.push("ra.id IS NULL");
  if (q) {
    where.push("(s.full_name LIKE ? OR s.reg_no LIKE ? OR s.mobile LIKE ? OR r.room_number LIKE ?)");
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const [paged, sum] = await Promise.all([
    paginate<Row>(
      `SELECT s.id, s.full_name, s.reg_no, s.course, s.year_of_study, s.mobile, s.status, IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v, s.out_since,
              r.room_number, bd.bed_no, b.code AS block_code, p.mobile AS parent_mobile
         FROM students s
         LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL LEFT JOIN rooms r ON r.id = ra.room_id LEFT JOIN beds bd ON bd.id = ra.bed_id LEFT JOIN blocks b ON b.id = r.block_id
         LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1 LEFT JOIN parents p ON p.id = sp.parent_id
        WHERE ${where.join(" AND ")}
        ORDER BY s.full_name`,
      params,
      sp.page,
      PAGE_SIZE
    ),
    // Whole-hostel numbers for the summary and the chip counts (not affected by the search)
    queryOne<Summary>(
      `SELECT COUNT(*) AS residents,
              SUM(s.out_since IS NOT NULL) AS out_now,
              SUM(s.status = 'on_leave') AS on_leave,
              SUM(NOT EXISTS (SELECT 1 FROM room_allocations ra WHERE ra.student_id = s.id AND ra.end_date IS NULL)) AS no_room
         FROM students s
        WHERE s.status IN ('active','on_leave')`
    ),
  ]);
  const n = (k: keyof Summary) => Number(sum?.[k] ?? 0);
  const tabCount: Record<string, number> = { all: n("residents"), out: n("out_now"), leave: n("on_leave"), noroom: n("no_room") };

  const rows = paged.rows;
  const link = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    Object.entries({ q, tab, ...o }).forEach(([k, v]) => v !== undefined && v !== "" && !(k === "tab" && v === "all") && p.set(k, String(v)));
    return `/staff/students${p.size ? `?${p}` : ""}`;
  };
  const chip = (on: boolean) =>
    cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition", on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body");

  const stats = [
    { key: "out", label: "Outside now", icon: DoorOpen, on: "bg-sky-50 text-sky-700" },
    { key: "leave", label: "On leave", icon: Plane, on: "bg-amber-50 text-amber-700" },
    { key: "noroom", label: "Without a room", icon: BedDouble, on: "bg-rose-50 text-rose-700" },
  ] as const;

  return (
    <>
      <PageHeader
        title="Students"
        description="Everyone living in the hostel. Tap a number to call."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-muted ring-1 ring-line">
            <Eye className="size-3.5" /> View only · changes are made by the hostel office
          </span>
        }
      />

      {/* Summary */}
      <Card className="mb-6 grid grid-cols-3 overflow-hidden p-0 sm:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
        <div className="col-span-3 border-b border-line px-5 py-4 sm:col-span-1 sm:border-b-0 sm:border-r">
          <p className="text-[13px] font-semibold text-muted">Residents</p>
          <p className="mt-0.5 font-display text-2xl font-semibold text-ink-900">
            <span className="num">{n("residents")}</span> <span className="text-lg">living here</span>
          </p>
        </div>
        {stats.map((s, i) => {
          const v = tabCount[s.key];
          return (
            <Link
              key={s.key}
              href={link({ tab: s.key, q: undefined, page: undefined })}
              className={cn("group flex min-w-0 flex-col justify-center px-4 py-3.5 transition hover:bg-canvas/60 sm:px-5", i > 0 && "border-l border-line")}
            >
              <span className="flex items-center gap-2">
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", v ? s.on : "bg-canvas text-muted")}>
                  <s.icon className="size-4" />
                </span>
                <span className="num text-xl font-semibold text-ink-900">{v}</span>
              </span>
              <span className="mt-1 truncate text-xs text-muted group-hover:text-body">{s.label}</span>
            </Link>
          );
        })}
      </Card>

      <Card className="overflow-hidden">
        {/* Filters */}
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
            {TABS.map((t) => (
              <Link key={t.key} href={link({ tab: t.key, page: undefined })} className={chip(tab === t.key)}>
                {t.label} <span className="num opacity-60">{tabCount[t.key]}</span>
              </Link>
            ))}
          </div>
          <form className="relative w-full shrink-0 lg:w-72" action="/staff/students">
            {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
            <input
              name="q"
              defaultValue={q}
              placeholder="Search name, reg. no, mobile or room…"
              className="h-10 w-full rounded-xl border border-line-strong bg-white pl-10 pr-3 text-sm placeholder:text-ink-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
            />
          </form>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            icon={<Users className="size-6" />}
            title={q ? `No students match "${q}"` : tab === "all" ? "No students" : "Nobody here right now"}
            description={q ? "Try a different name, number or room." : undefined}
          />
        ) : (
          <>
            {/* Column names (wider screens) */}
            <div className={cn(GRID, "hidden border-b border-line bg-canvas/50 px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted md:grid")}>
              <span>Student</span>
              <span>Room</span>
              <span>Call</span>
              <span>Now</span>
            </div>
            <ul className="divide-y divide-line">
              {rows.map((s) => {
                const st = STUDENT_STATUS[s.status] ?? { label: s.status, tone: "slate" as const };
                return (
                  <li key={s.id} className={cn(GRID, "group items-center gap-y-2 px-4 py-3 transition hover:bg-canvas/50 sm:px-5")}>
                    {/* Student */}
                    <Link href={`/staff/students/${s.id}`} className="order-1 flex min-w-0 items-center gap-3">
                      <StudentPhoto id={s.id} name={s.full_name} v={s.photo_v} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-body group-hover:text-brand-700">{s.full_name}</span>
                        <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                          <span>{s.reg_no}</span>
                          {(s.course || s.year_of_study) && (
                            <>
                              <span aria-hidden className="text-ink-300">
                                ·
                              </span>
                              <span className="truncate">
                                {s.course}
                                {s.course && s.year_of_study ? ", " : ""}
                                {s.year_of_study ? `Year ${s.year_of_study}` : ""}
                              </span>
                            </>
                          )}
                        </span>
                      </span>
                    </Link>

                    {/* Room */}
                    <div className="order-3 min-w-0 pl-14 md:order-2 md:pl-0">
                      {s.room_number ? (
                        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold text-body">
                          <span className="rounded-md bg-ink-900 px-1.5 py-0.5 text-[10px] font-bold text-saffron-300">{s.block_code}</span>
                          {s.room_number}
                          {s.bed_no != null && <span className="text-xs font-medium text-muted">bed {s.bed_no}</span>}
                        </span>
                      ) : (
                        <Badge tone="amber">No room</Badge>
                      )}
                      {s.out_since && (
                        <p className="mt-0.5 flex items-start gap-1 text-[11px] font-semibold leading-snug text-sky-700">
                          <DoorOpen className="mt-px size-3 shrink-0" />
                          <span>Out since {formatDate(s.out_since, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                        </p>
                      )}
                    </div>

                    {/* Call */}
                    <div className="order-4 flex min-w-0 flex-col items-end gap-0.5 justify-self-end text-right md:order-3 md:items-start md:justify-self-stretch md:text-left">
                      <a href={`tel:${s.mobile}`} className="num inline-flex items-center gap-1.5 py-0.5 text-sm font-semibold text-body hover:text-brand-700" title={`Call ${s.full_name}`}>
                        <Phone className="size-3.5 shrink-0 text-brand-600" />
                        {s.mobile}
                      </a>
                      {s.parent_mobile ? (
                        <a href={`tel:${s.parent_mobile}`} className="inline-flex items-center gap-1.5 py-0.5 text-xs text-muted hover:text-brand-700" title="Call parent">
                          <span className="font-semibold">Parent</span>
                          <span className="num">{s.parent_mobile}</span>
                        </a>
                      ) : (
                        <span className="text-xs text-ink-300">No parent number</span>
                      )}
                    </div>

                    {/* Now */}
                    <div className="order-2 flex flex-col items-end md:order-4 md:items-start">
                      {s.out_since ? (
                        <Badge tone="sky" dot>
                          Outside
                        </Badge>
                      ) : (
                        <Badge tone={st.tone} dot>
                          {s.status === "active" ? "In hostel" : st.label}
                        </Badge>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <Pagination {...paged} path="/staff/students" params={{ q, tab: tab === "all" ? undefined : tab }} noun={["student", "students"]} />
      </Card>
    </>
  );
}
