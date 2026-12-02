import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, Camera, DoorOpen, FileSpreadsheet, GraduationCap, MessagesSquare, Search, UserPlus, Users } from "lucide-react";
import { cn, formatDate, pct } from "@/lib/utils";
import { queryOne } from "@/lib/db";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { Card } from "@/components/ui/card";
import { Badge, STUDENT_STATUS } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { StudentPhoto } from "@/components/student-photo";
import { requirePage } from "@/lib/rbac";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Students" };

const PAGE_SIZE = 25;
const TABS = [
  { key: "current", label: "Current residents" },
  { key: "unallocated", label: "Without room" },
  { key: "nophoto", label: "No photo" },
  { key: "vacated", label: "Left hostel" },
  { key: "all", label: "All" },
];

type Row = {
  photo_v: number | null;
  id: number;
  full_name: string;
  reg_no: string;
  course: string | null;
  department: string | null;
  year_of_study: number | null;
  mobile: string;
  status: string;
  out_since: string | null;
  food_preference: string;
  room_number: string | null;
  bed_no: number | null;
  block_code: string | null;
};

type Summary = {
  total: number;
  residents: number;
  veg: number;
  on_leave: number;
  suspended: number;
  out_now: number;
  no_photo: number;
  vacated: number;
  unallocated: number;
};

/** Shared column layout: one row of four on wider screens, two short rows on phones. */
const GRID = "grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,0.95fr)_7.5rem]";

function FoodMark({ veg, label }: { veg: boolean; label?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold", veg ? "text-brand-700" : "text-rose-700")} title={veg ? "Veg" : "Non-veg"}>
      <span className={cn("grid size-3.5 shrink-0 place-items-center rounded-[3px] border", veg ? "border-brand-600" : "border-rose-600")}>
        <span className={cn("size-1.5 rounded-full", veg ? "bg-brand-600" : "bg-rose-600")} />
      </span>
      {label !== false && (veg ? "Veg" : "Non-veg")}
    </span>
  );
}

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ q?: string; tab?: string; page?: string }> }) {
  await requirePage("students");
  const may = await perms("students");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const tab = TABS.some((t) => t.key === sp.tab) ? sp.tab! : "current";

  const where: string[] = [];
  const params: (string | number)[] = [];
  if (tab === "current") where.push("s.status IN ('active','on_leave','suspended')");
  if (tab === "vacated") where.push("s.status = 'vacated'");
  if (tab === "unallocated") where.push("s.status IN ('active','on_leave') AND ra.id IS NULL");
  if (tab === "nophoto") where.push("s.status IN ('active','on_leave','suspended') AND s.photo_path IS NULL");
  if (q) {
    where.push("(s.full_name LIKE ? OR s.reg_no LIKE ? OR s.mobile LIKE ? OR s.email LIKE ? OR r.room_number LIKE ?)");
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const from = `FROM students s
    LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL
    LEFT JOIN rooms r ON r.id = ra.room_id
    LEFT JOIN beds bd ON bd.id = ra.bed_id
    LEFT JOIN blocks b ON b.id = r.block_id`;

  const [paged, sum] = await Promise.all([
    paginate<Row>(
      `SELECT s.id, s.full_name, s.reg_no, s.course, s.department, s.year_of_study, s.mobile, s.status, s.out_since, s.food_preference, IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v,
              r.room_number, bd.bed_no, b.code AS block_code
         ${from} ${whereSql}
        ORDER BY s.full_name`,
      params,
      sp.page,
      PAGE_SIZE
    ),
    // Whole-hostel numbers for the summary and the tab counts (not affected by the search)
    queryOne<Summary>(
      `SELECT COUNT(*) AS total,
              SUM(s.status IN ('active','on_leave','suspended')) AS residents,
              SUM(s.status IN ('active','on_leave','suspended') AND s.food_preference = 'veg') AS veg,
              SUM(s.status = 'on_leave') AS on_leave,
              SUM(s.status = 'suspended') AS suspended,
              SUM(s.status IN ('active','on_leave','suspended') AND s.out_since IS NOT NULL) AS out_now,
              SUM(s.status IN ('active','on_leave','suspended') AND s.photo_path IS NULL) AS no_photo,
              SUM(s.status = 'vacated') AS vacated,
              SUM(s.status IN ('active','on_leave') AND NOT EXISTS (SELECT 1 FROM room_allocations ra WHERE ra.student_id = s.id AND ra.end_date IS NULL)) AS unallocated
         FROM students s`
    ),
  ]);
  const openQuestions = Number((await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM parent_queries WHERE status = 'open'"))?.n ?? 0);
  const n = (k: keyof Summary) => Number(sum?.[k] ?? 0);
  const residents = n("residents");
  const veg = n("veg");
  const nonVeg = Math.max(0, residents - veg);
  const tabCount: Record<string, number> = { current: residents, unallocated: n("unallocated"), nophoto: n("no_photo"), vacated: n("vacated"), all: n("total") };

  const rows = paged.rows;
  const link = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    Object.entries({ q, tab, ...o }).forEach(([k, v]) => v !== undefined && v !== "" && p.set(k, String(v)));
    return `/admin/students${p.size ? `?${p}` : ""}`;
  };
  const chip = (on: boolean) =>
    cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition", on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body");

  return (
    <>
      <PageHeader
        title="Students"
        description="Everyone who lives, or has lived, in the hostel."
        actions={
          <>
            <LinkButton href="/admin/students/questions" variant="secondary">
              <MessagesSquare className="size-4" /> Parent questions
              {openQuestions > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">{openQuestions}</span>}
            </LinkButton>
            {may.add && (
            <>
              <LinkButton href="/admin/students/import" variant="secondary">
                <FileSpreadsheet className="size-4" /> Import from Excel
              </LinkButton>
              <LinkButton href="/admin/students/new">
                <UserPlus className="size-4" /> Add student
              </LinkButton>
            </>
            )}
          </>
        }
      />

      {/* Summary */}
      <div className="mb-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-muted">Residents</p>
              <p className="mt-0.5 font-display text-2xl font-semibold text-ink-900">
                <span className="num">{residents}</span> living in the hostel
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-700 ring-1 ring-amber-100">
                <span className="num">{n("on_leave")}</span> on leave
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 font-semibold text-sky-700 ring-1 ring-sky-100">
                <DoorOpen className="size-3.5" />
                <span className="num">{n("out_now")}</span> out right now
              </span>
              {n("suspended") > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 ring-1 ring-rose-100">
                  <span className="num">{n("suspended")}</span> suspended
                </span>
              )}
            </div>
          </div>
          <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-canvas">
            {veg > 0 && <span className="bg-brand-500" style={{ width: `${(veg / Math.max(1, residents)) * 100}%` }} title={`Veg: ${veg}`} />}
            {nonVeg > 0 && <span className="bg-rose-400" style={{ width: `${(nonVeg / Math.max(1, residents)) * 100}%` }} title={`Non-veg: ${nonVeg}`} />}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <FoodMark veg label={false} />
              <span className="font-semibold text-body">Veg</span>
              <span className="num text-muted">
                {veg} · {pct(veg, residents)}%
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FoodMark veg={false} label={false} />
              <span className="font-semibold text-body">Non-veg</span>
              <span className="num text-muted">
                {nonVeg} · {pct(nonVeg, residents)}%
              </span>
            </span>
            <Link href={link({ tab: "vacated", q: undefined, page: undefined })} className="ml-auto font-semibold text-muted hover:text-brand-700">
              <span className="num">{n("vacated")}</span> have left the hostel
            </Link>
          </div>
        </Card>

        <Card className="grid grid-cols-2 divide-x divide-line overflow-hidden p-0">
          {(
            [
              { key: "unallocated", label: "Without a room", icon: <BedDouble className="size-[18px]" />, warn: "bg-amber-50 text-amber-700" },
              { key: "nophoto", label: "Without a photo", icon: <Camera className="size-[18px]" />, warn: "bg-rose-50 text-rose-700" },
            ] as const
          ).map((c) => {
            const v = tabCount[c.key];
            return (
              <Link key={c.key} href={link({ tab: c.key, q: undefined, page: undefined })} className="group flex flex-col justify-center px-5 py-4 transition hover:bg-canvas/60">
                <span className={cn("grid size-9 place-items-center rounded-xl", v ? c.warn : "bg-emerald-50 text-emerald-700")}>{c.icon}</span>
                <p className={cn("num mt-2 text-2xl font-semibold", v ? "text-ink-900" : "text-emerald-700")}>{v}</p>
                <p className="text-xs text-muted group-hover:text-body">{c.label}</p>
              </Link>
            );
          })}
          <p className="col-span-2 border-t border-line bg-canvas/50 px-5 py-2.5 text-[11.5px] text-muted">Current residents only. Click to see who.</p>
        </Card>
      </div>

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
          <form className="relative w-full shrink-0 lg:w-72" action="/admin/students">
            <input type="hidden" name="tab" value={tab} />
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
            <input
              name="q"
              defaultValue={q}
              placeholder="Search name, reg. no, mobile, room…"
              className="h-10 w-full rounded-xl border border-line-strong bg-white pl-10 pr-3 text-sm placeholder:text-ink-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
            />
          </form>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            icon={<Users className="size-6" />}
            title={q ? `No students match "${q}"` : "No students here yet"}
            description={q ? "Try a different name, number or room." : "Add students one by one, or import many at once from Excel."}
            action={!q && may.add && <LinkButton href="/admin/students/new">Add student</LinkButton>}
          />
        ) : (
          <>
            {/* Column names (wider screens) */}
            <div className={cn(GRID, "hidden border-b border-line bg-canvas/50 px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted md:grid")}>
              <span>Student</span>
              <span>Course</span>
              <span>Room</span>
              <span>Status</span>
            </div>
            <ul className="divide-y divide-line">
              {rows.map((s) => {
                const st = STUDENT_STATUS[s.status] ?? { label: s.status, tone: "slate" as const };
                const veg = s.food_preference === "veg";
                const out = s.out_since && s.status !== "vacated";
                return (
                  <li key={s.id} className={cn(GRID, "group relative items-center gap-y-2 px-4 py-3 transition hover:bg-canvas/50 sm:px-5", s.status === "vacated" && "bg-stone-50/50")}>
                    {/* Student */}
                    <Link href={`/admin/students/${s.id}`} className="order-1 flex min-w-0 items-center gap-3">
                      <StudentPhoto id={s.id} name={s.full_name} v={s.photo_v} className={cn(s.status === "vacated" && "opacity-60 grayscale")} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-body group-hover:text-brand-700">{s.full_name}</span>
                        <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                          <span>{s.reg_no}</span>
                          <span aria-hidden className="text-ink-300">
                            ·
                          </span>
                          <span className="num">{s.mobile}</span>
                        </span>
                      </span>
                    </Link>

                    {/* Course */}
                    <div className="order-3 min-w-0 pl-14 md:order-2 md:pl-0">
                      <p className="flex items-center gap-1.5 truncate text-sm text-body">
                        <GraduationCap className="size-3.5 shrink-0 text-muted md:hidden" />
                        <span className="truncate">{s.course ?? "—"}</span>
                      </p>
                      {(s.department || s.year_of_study) && (
                        <p className="truncate pl-5 text-xs text-muted md:pl-0">
                          {s.department}
                          {s.department && s.year_of_study ? " · " : ""}
                          {s.year_of_study ? `Year ${s.year_of_study}` : ""}
                        </p>
                      )}
                    </div>

                    {/* Room */}
                    <div className="order-4 min-w-0 max-w-[10rem] justify-self-end text-right md:order-3 md:max-w-none md:justify-self-stretch md:text-left">
                      {s.room_number ? (
                        <span className="inline-flex flex-wrap items-center justify-end gap-x-2 gap-y-0.5 font-semibold text-body md:justify-start">
                          <span className="rounded-md bg-ink-900 px-1.5 py-0.5 text-[10px] font-bold text-saffron-300">{s.block_code}</span>
                          {s.room_number}
                          {s.bed_no != null && <span className="text-xs font-medium text-muted">bed {s.bed_no}</span>}
                        </span>
                      ) : s.status === "vacated" ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <Badge tone="amber">Not allocated</Badge>
                      )}
                      {out && (
                        <p className="mt-0.5 flex items-start justify-end gap-1 text-[11px] font-semibold leading-snug text-sky-700 md:justify-start">
                          <DoorOpen className="mt-px size-3 shrink-0" />
                          <span>Out since {formatDate(s.out_since, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                        </p>
                      )}
                    </div>

                    {/* Status and food */}
                    <div className="order-2 flex flex-col items-end gap-1 md:order-4 md:items-start">
                      <Badge tone={st.tone} dot>
                        {st.label}
                      </Badge>
                      <FoodMark veg={veg} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <Pagination {...paged} path="/admin/students" params={{ q, tab: tab === "current" ? undefined : tab }} noun={["student", "students"]} />
      </Card>
    </>
  );
}
