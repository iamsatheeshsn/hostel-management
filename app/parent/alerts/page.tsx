import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { AlertsList } from "@/components/alerts-list";

export const metadata: Metadata = { title: "Alerts" };

export default async function ParentAlerts({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireRole("parent");
  return (
    <>
      <PageHeader title="Alerts" description="Every message the hostel has sent you. You also receive these by email and WhatsApp." />
      <Card className="overflow-hidden">
        <AlertsList userId={session.uid} path="/parent/alerts" params={await searchParams} />
      </Card>
    </>
  );
}
