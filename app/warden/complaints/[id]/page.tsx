import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { ComplaintDetail } from "@/components/complaints/office-detail";

export const metadata: Metadata = { title: "Complaint" };

export default async function WardenComplaint({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole("warden");
  return <ComplaintDetail session={session} id={Number((await params).id)} base="/warden/complaints" />;
}
