import type { Metadata } from "next";
import { requirePage } from "@/lib/rbac";
import { ComplaintList } from "@/components/complaints/office-list";

export const metadata: Metadata = { title: "Complaints" };

export default async function WardenComplaints({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { session } = await requirePage("complaints");
  return <ComplaintList session={session} base="/warden/complaints" sp={await searchParams} />;
}
