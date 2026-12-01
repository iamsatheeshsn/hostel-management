import type { Metadata } from "next";
import Link from "next/link";
import { Search, Users } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { Badge, STUDENT_STATUS } from "@/components/ui/badge";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";
import { StudentPhoto } from "@/components/student-photo";

export const metadata: Metadata = { title: "Students" };

export default async function StaffStudents({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await requirePage("students");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const like = `%${q}%`;
  const paged = await paginate<{ id: number; full_name: string; reg_no: string; course: string | null; mobile: string; status: string; photo_v: number | null; out_since: string | null; room_number: string | null; block_code: string | null; parent_mobile: string | null }>(
    `SELECT s.id, s.full_name, s.reg_no, s.course, s.mobile, s.status, IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v, s.out_since, r.room_number, b.code AS block_code, p.mobile AS parent_mobile
       FROM students s
       LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL LEFT JOIN rooms r ON r.id = ra.room_id LEFT JOIN blocks b ON b.id = r.block_id
       LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1 LEFT JOIN parents p ON p.id = sp.parent_id
      WHERE s.status IN ('active','on_leave') ${q ? "AND (s.full_name LIKE ? OR s.reg_no LIKE ? OR s.mobile LIKE ? OR r.room_number LIKE ?)" : ""}
      ORDER BY s.full_name`,
    q ? [like, like, like, like] : [],
    sp.page,
    20
  );
  const rows = paged.rows;

  return (
    <>
      <PageHeader title="Students" description="Everyone living in the hostel. View only: changes are made by the hostel office." />
      <Card className="overflow-hidden">
        <form className="relative border-b border-line p-4" action="/staff/students">
          <Search className="pointer-events-none absolute left-7 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
          <input name="q" defaultValue={q} placeholder="Search name, reg. no, mobile or room…" className="h-11 w-full rounded-xl border border-line-strong bg-white pl-10 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100" />
        </form>
        {rows.length === 0 ? (
          <EmptyState icon={<Users className="size-6" />} title={q ? `No students match "${q}"` : "No students"} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Student</Th>
                <Th>Room</Th>
                <Th>Mobile</Th>
                <Th>Parent</Th>
                <Th>Now</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="group hover:bg-canvas/60">
                  <Td>
                    <Link href={`/staff/students/${s.id}`} className="flex items-center gap-3">
                      <StudentPhoto id={s.id} name={s.full_name} v={s.photo_v} />
                      <span>
                        <span className="block font-semibold text-body group-hover:text-brand-700">{s.full_name}</span>
                        <span className="block text-xs text-muted">
                          {s.reg_no} · {s.course ?? "—"}
                        </span>
                      </span>
                    </Link>
                  </Td>
                  <Td className="whitespace-nowrap font-semibold">{s.room_number ? `${s.block_code} ${s.room_number}` : <Badge tone="amber">No room</Badge>}</Td>
                  <Td className="tabular-nums">
                    <a href={`tel:${s.mobile}`} className="hover:text-brand-700">
                      {s.mobile}
                    </a>
                  </Td>
                  <Td className="tabular-nums text-muted">{s.parent_mobile ? <a href={`tel:${s.parent_mobile}`} className="hover:text-brand-700">{s.parent_mobile}</a> : "—"}</Td>
                  <Td>
                    {s.out_since ? (
                      <Badge tone="violet" dot>
                        Outside
                      </Badge>
                    ) : (
                      <Badge tone={STUDENT_STATUS[s.status].tone} dot>
                        In hostel
                      </Badge>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination {...paged} path="/staff/students" params={{ q }} noun={["student", "students"]} />
      </Card>
    </>
  );
}
