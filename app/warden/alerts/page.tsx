import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { AlertsPage } from "@/components/alerts-page";

export const metadata: Metadata = { title: "Alerts" };

export default async function WardenAlerts({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  const session = await requireRole("warden");
  return <AlertsPage userId={session.uid} role="warden" path="/warden/alerts" params={await searchParams} />;
}
