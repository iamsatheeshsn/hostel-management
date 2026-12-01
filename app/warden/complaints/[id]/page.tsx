import type { Metadata } from "next";
import { requirePage } from "@/lib/rbac";
import { ComplaintDetail } from "@/components/complaints/office-detail";

export const metadata: Metadata = { title: "Complaint" };

export default async function WardenComplaint({ params }: { params: Promise<{ id: string }> }) {
  const { session } = await requirePage("complaints");
  return <ComplaintDetail session={session} id={Number((await params).id)} base="/warden/complaints" />;
}
