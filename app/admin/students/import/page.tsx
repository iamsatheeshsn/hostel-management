import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { ImportClient } from "./import-client";

export const metadata: Metadata = { title: "Import students" };

export default async function ImportStudentsPage() {
  await requireRole("admin");
  return (
    <>
      <PageHeader
        title="Import students from Excel"
        description="Add many students at once. Each row is checked before anything is saved."
        crumbs={[{ label: "Students", href: "/admin/students" }, { label: "Import" }]}
      />
      <ImportClient />
    </>
  );
}
