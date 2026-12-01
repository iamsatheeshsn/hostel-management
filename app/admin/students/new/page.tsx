import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/misc";
import { today } from "@/lib/utils";
import { StudentForm } from "../student-form";
import { createStudentAction } from "../actions";
import { masterOptions, studentExtraFields } from "@/lib/masters";
import { requirePage } from "@/lib/rbac";

export const metadata: Metadata = { title: "Add student" };

export default async function NewStudentPage() {
  await requirePage("students", "add");
  const [courses, departments, extras] = await Promise.all([masterOptions("course"), masterOptions("department"), studentExtraFields()]);
  return (
    <>
      <PageHeader
        title="Add student"
        description="Student and parent logins are created automatically. You can allocate a room right after saving."
        crumbs={[{ label: "Students", href: "/admin/students" }, { label: "Add student" }]}
      />
      <StudentForm action={createStudentAction} values={{ joined_on: today() }} submitLabel="Save student" cancelHref="/admin/students" courses={courses.map((c) => c.value)} departments={departments.map((d) => d.value)} extras={extras} />
    </>
  );
}
