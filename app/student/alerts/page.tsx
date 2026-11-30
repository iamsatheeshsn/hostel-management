import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { unreadCount } from "@/lib/notify";
import { AlertsList } from "@/components/alerts-list";
import { AppCard, LargeTitle } from "@/components/student/ui";

export const metadata: Metadata = { title: "Alerts" };

export default async function StudentAlerts({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireRole("student");
  const unread = await unreadCount(session.uid);
  return (
    <div className="space-y-5">
      <LargeTitle title="Alerts" sub={unread ? "Messages from the hostel" : "You're all caught up"} />
      <AppCard className="overflow-hidden">
        <AlertsList userId={session.uid} path="/student/alerts" params={await searchParams} />
      </AppCard>
    </div>
  );
}
