import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { ComplaintDetail } from "@/components/complaints/office-detail";

export const metadata: Metadata = { title: "Complaint" };

export default async function AdminComplaint({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole("admin");
  return <ComplaintDetail session={session} id={Number((await params).id)} base="/admin/complaints" />;
}
