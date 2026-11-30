import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { ComplaintList } from "@/components/complaints/office-list";

export const metadata: Metadata = { title: "Complaints" };

export default async function WardenComplaints({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireRole("warden");
  return <ComplaintList session={session} base="/warden/complaints" sp={await searchParams} />;
}
