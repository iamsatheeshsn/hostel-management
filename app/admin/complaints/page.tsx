import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { ComplaintList } from "@/components/complaints/office-list";

export const metadata: Metadata = { title: "Complaints" };

export default async function AdminComplaints({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireRole("admin");
  return <ComplaintList session={session} base="/admin/complaints" sp={await searchParams} />;
}
