import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { AlertsList } from "@/components/alerts-list";

export const metadata: Metadata = { title: "Alerts" };

export default async function WardenAlerts({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireRole("warden");
  return (
    <>
      <PageHeader title="Alerts" description="Late returns and other messages for you." />
      <Card className="overflow-hidden">
        <AlertsList userId={session.uid} path="/warden/alerts" params={await searchParams} />
      </Card>
    </>
  );
}
