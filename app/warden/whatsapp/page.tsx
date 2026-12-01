import type { Metadata } from "next";
import { Clock, MessageCircle, Users } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { queryOne } from "@/lib/db";
import { cn, formatDate } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { WhatsAppQueue } from "@/components/whatsapp-queue";

export const metadata: Metadata = { title: "WhatsApp to send" };

/** "3 h", "2 days": how long the oldest message has been waiting. */
function waitingFor(minutes: number) {
  const mins = Math.max(0, Math.round(minutes));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 48) return `${h} h`;
  return `${Math.floor(h / 24)} days`;
}

export default async function WardenWhatsApp({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePage("whatsapp");
  // Read-only summary of the same queue the list below shows (the database clock gives the age, in the hostel's time zone)
  const summary = await queryOne<{ n: number; parents: number; oldest: string | null; mins: number | null }>(
    `SELECT COUNT(*) AS n, COUNT(DISTINCT to_address) AS parents, MIN(created_at) AS oldest, TIMESTAMPDIFF(MINUTE, MIN(created_at), NOW()) AS mins
       FROM notifications WHERE channel = 'whatsapp' AND status = 'manual'`
  );
  const waiting = Number(summary?.n ?? 0);
  const stats = [
    { label: "Waiting", value: String(waiting), sub: waiting === 1 ? "message" : "messages", icon: MessageCircle, tile: "bg-[#25d366] text-[#073b1f]" },
    { label: "Parents", value: String(Number(summary?.parents ?? 0)), sub: "to message", icon: Users, tile: "bg-gradient-to-br from-sky-400 to-blue-600 text-white" },
    ...(summary?.oldest
      ? [
          {
            label: "Oldest",
            value: waitingFor(Number(summary.mins ?? 0)),
            sub: `since ${formatDate(summary.oldest, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`,
            icon: Clock,
            tile: "bg-gradient-to-br from-amber-300 to-orange-500 text-white",
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader title="WhatsApp to send" description="Tap Send to open WhatsApp with the message ready, then press send in WhatsApp." />
      {waiting > 0 && (
        <div className={cn("mb-5 grid animate-fade-up gap-3", stats.length === 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2")}>
          {stats.map((s, i) => (
            <div key={s.label} className={cn("flex min-w-0 items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-card ring-1 ring-line/80", i === 2 && "col-span-2 sm:col-span-1")}>
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl shadow-sm", s.tile)}>
                <s.icon className="size-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{s.label}</span>
                <span className="num block text-xl font-semibold leading-tight text-ink-900">{s.value}</span>
                <span className="block truncate text-[11px] text-muted">{s.sub}</span>
              </span>
            </div>
          ))}
        </div>
      )}
      <Card className="overflow-hidden">
        <WhatsAppQueue path="/warden/whatsapp" params={await searchParams} />
      </Card>
    </>
  );
}
