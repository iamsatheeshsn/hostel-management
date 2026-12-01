import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { queryOne } from "@/lib/db";
import { PageHeader } from "@/components/ui/misc";
import { StudentForm, type StudentValues } from "../../student-form";
import { updateStudentAction } from "../../actions";
import { masterOptions, studentExtraFields, studentExtraValues } from "@/lib/masters";
import { requirePage } from "@/lib/rbac";

export const metadata: Metadata = { title: "Edit student" };

export default async function EditStudentPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("students", "edit");
  const { id } = await params;
  const s = await queryOne<StudentValues>(
    `SELECT s.id, s.full_name, s.reg_no, s.gender, s.dob, s.course, s.department, s.year_of_study, s.mobile, s.email, s.address,
            s.blood_group, s.food_preference, s.allergies, s.joined_on, IF(s.photo_path IS NULL, NULL, UNIX_TIMESTAMP(s.updated_at)) AS photo_v,
            p.name AS parent_name, p.relation AS parent_relation, p.mobile AS parent_mobile, p.whatsapp AS parent_whatsapp, p.email AS parent_email
       FROM students s
       LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1
       LEFT JOIN parents p ON p.id = sp.parent_id
      WHERE s.id = ?`,
    [Number(id)]
  );
  if (!s) notFound();
  if (s.parent_whatsapp === s.parent_mobile) s.parent_whatsapp = "";
  const current = await studentExtraValues(Number(id));
  for (const [k, val] of Object.entries(current)) s[`x_${k}`] = val;
  const [courses, departments, extras] = await Promise.all([masterOptions("course", String(s.course ?? "")), masterOptions("department", String(s.department ?? "")), studentExtraFields(current)]);
  return (
    <>
      <PageHeader
        title={`Edit ${s.full_name}`}
        crumbs={[{ label: "Students", href: "/admin/students" }, { label: String(s.full_name), href: `/admin/students/${id}` }, { label: "Edit" }]}
      />
      <StudentForm action={updateStudentAction} values={s} submitLabel="Save changes" cancelHref={`/admin/students/${id}`} courses={courses.map((c) => c.value)} departments={departments.map((d) => d.value)} extras={extras} />
    </>
  );
}
