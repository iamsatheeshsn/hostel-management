import type { Metadata } from "next";
import Link from "next/link";
import { FileSpreadsheet, Search, UserPlus, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader, EmptyState, Table, Th, Td } from "@/components/ui/misc";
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
  food_preference: string;
  room_number: string | null;
  bed_no: number | null;
  block_code: string | null;
};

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

  const paged = await paginate<Row>(
    `SELECT s.id, s.full_name, s.reg_no, s.course, s.department, s.year_of_study, s.mobile, s.status, s.food_preference, IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v,
            r.room_number, bd.bed_no, b.code AS block_code
       ${from} ${whereSql}
      ORDER BY s.full_name`,
    params,
    sp.page,
    PAGE_SIZE
  );
  const rows = paged.rows;
  const link = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    Object.entries({ q, tab, ...o }).forEach(([k, v]) => v !== undefined && v !== "" && p.set(k, String(v)));
    return `/admin/students${p.size ? `?${p}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Students"
        description="Everyone who lives, or has lived, in the hostel."
        actions={
          may.add && (
            <>
              <LinkButton href="/admin/students/import" variant="secondary">
                <FileSpreadsheet className="size-4" /> Import from Excel
              </LinkButton>
              <LinkButton href="/admin/students/new">
                <UserPlus className="size-4" /> Add student
              </LinkButton>
            </>
          )
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-canvas p-1">
            {TABS.map((t) => (
              <Link
                key={t.key}
                href={link({ tab: t.key })}
                className={cn(
                  "whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition",
                  tab === t.key ? "bg-white text-body shadow-card" : "text-muted hover:text-body"
                )}
              >
                {t.label}
              </Link>
            ))}
          </div>
          <form className="relative w-full lg:w-80" action="/admin/students">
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
          <Table>
            <thead>
              <tr>
                <Th>Student</Th>
                <Th>Course</Th>
                <Th>Room</Th>
                <Th>Mobile</Th>
                <Th>Food</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const st = STUDENT_STATUS[s.status];
                return (
                  <tr key={s.id} className="group transition hover:bg-canvas/60">
                    <Td>
                      <Link href={`/admin/students/${s.id}`} className="flex items-center gap-3">
                        <StudentPhoto id={s.id} name={s.full_name} v={s.photo_v} />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-body group-hover:text-brand-700">{s.full_name}</span>
                          <span className="block text-xs text-muted">{s.reg_no}</span>
                        </span>
                      </Link>
                    </Td>
                    <Td>
                      <span className="block text-body">{s.course ?? "—"}</span>
                      <span className="block text-xs text-muted">
                        {s.department}
                        {s.year_of_study ? ` · Year ${s.year_of_study}` : ""}
                      </span>
                    </Td>
                    <Td>
                      {s.room_number ? (
                        <span className="inline-flex items-center gap-2 whitespace-nowrap font-semibold text-body">
                          <span className="rounded-md bg-ink-900 px-1.5 py-0.5 text-[10px] font-bold text-saffron-300">{s.block_code}</span>
                          {s.room_number}
                          <span className="text-xs font-medium text-muted">bed {s.bed_no}</span>
                        </span>
                      ) : s.status === "vacated" ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <Badge tone="amber">Not allocated</Badge>
                      )}
                    </Td>
                    <Td className="tabular-nums text-muted">{s.mobile}</Td>
                    <Td>
                      <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold", s.food_preference === "veg" ? "text-brand-700" : "text-rose-700")}>
                        <span className={cn("grid size-3.5 place-items-center rounded-[3px] border", s.food_preference === "veg" ? "border-brand-600" : "border-rose-600")}>
                          <span className={cn("size-1.5 rounded-full", s.food_preference === "veg" ? "bg-brand-600" : "bg-rose-600")} />
                        </span>
                        {s.food_preference === "veg" ? "Veg" : "Non-veg"}
                      </span>
                    </Td>
                    <Td>
                      <Badge tone={st.tone} dot>
                        {st.label}
                      </Badge>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}

        <Pagination {...paged} path="/admin/students" params={{ q, tab: tab === "current" ? undefined : tab }} noun={["student", "students"]} />
      </Card>
    </>
  );
}
