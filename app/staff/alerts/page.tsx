import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { AlertsPage } from "@/components/alerts-page";

export const metadata: Metadata = { title: "Alerts" };

export default async function StaffAlerts({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  const session = await requireRole("staff");
  return <AlertsPage userId={session.uid} role="staff" path="/staff/alerts" params={await searchParams} />;
}
