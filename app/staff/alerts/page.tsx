import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { AlertsList } from "@/components/alerts-list";

export const metadata: Metadata = { title: "Alerts" };

export default async function StaffAlerts({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireRole("staff");
  return (
    <>
      <PageHeader title="Alerts" description="Late returns and unplanned exits." />
      <Card className="overflow-hidden">
        <AlertsList userId={session.uid} path="/staff/alerts" params={await searchParams} />
      </Card>
    </>
  );
}
