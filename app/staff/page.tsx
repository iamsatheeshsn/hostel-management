import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, Bell, ChevronRight, MessageCircle, Users, type LucideIcon } from "lucide-react";
import { can, requirePage } from "@/lib/rbac";
import { queryOne } from "@/lib/db";
import { unreadCount } from "@/lib/notify";
import { nowSql } from "@/lib/leave";
import { cn, formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/ui/misc";
import { MovementBoard } from "@/components/movement-board";
import { UnplannedExit } from "@/components/movement-forms";
import { searchResidentsAction } from "@/app/leave-actions";

export const metadata: Metadata = { title: "Gate" };

type QuickLink = { href: string; label: string; sub: string; icon: LucideIcon; tile: string; count?: number; hot?: boolean };

// Static class names so Tailwind keeps them
const COLS: Record<number, string> = { 1: "sm:grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-4" };

export default async function StaffHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { session } = await requirePage("leave");
  const [canGate, canStudents, canRooms, canWhatsApp] = await Promise.all([can("leave", "add"), can("students"), can("rooms"), can("whatsapp")]);
  const [counts, unread] = await Promise.all([
    queryOne<{ residents: number; whatsapp: number }>(
      `SELECT (SELECT COUNT(*) FROM students WHERE status IN ('active','on_leave')) AS residents,
              (SELECT COUNT(*) FROM notifications WHERE channel = 'whatsapp' AND status = 'manual') AS whatsapp`
    ),
    unreadCount(session.uid),
  ]);
  const residents = Number(counts?.residents ?? 0);
  const whatsapp = Number(counts?.whatsapp ?? 0);
  const alerts = Number(unread ?? 0);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const today = formatDate(nowSql().slice(0, 10), { weekday: "long", day: "numeric", month: "long" });

  // Same permissions as the menu: a link shows only when its screen would open
  const links: QuickLink[] = [
    ...(canStudents
      ? [{ href: "/staff/students", label: "Students", sub: `${residents} living here`, icon: Users, tile: "bg-gradient-to-br from-brand-400 to-brand-600 text-white" }]
      : []),
    ...(canRooms ? [{ href: "/staff/rooms", label: "Rooms", sub: "Who sleeps where", icon: BedDouble, tile: "bg-gradient-to-br from-sky-400 to-blue-600 text-white" }] : []),
    ...(canWhatsApp
      ? [
          {
            href: "/staff/whatsapp",
            label: "WhatsApp to send",
            sub: whatsapp ? `${whatsapp} waiting` : "All sent",
            icon: MessageCircle,
            tile: whatsapp ? "bg-[#25d366] text-[#073b1f]" : "bg-canvas text-muted ring-1 ring-line",
            count: whatsapp,
            hot: whatsapp > 0,
          },
        ]
      : []),
    {
      href: "/staff/alerts",
      label: "Alerts",
      sub: alerts ? `${alerts} new` : "Nothing new",
      icon: Bell,
      tile: alerts ? "bg-gradient-to-br from-amber-300 to-orange-500 text-white" : "bg-canvas text-muted ring-1 ring-line",
      count: alerts,
    },
  ];

  return (
    <>
      <PageHeader
        title={`${greeting}, ${session.name.split(" ")[0]}`}
        description={`${today} · Record every student who leaves or comes back. Parents are told automatically.`}
        actions={canGate && <UnplannedExit search={searchResidentsAction} />}
      />

      {/* Quick links */}
      <nav aria-label="Quick links" className={cn("mb-6 grid animate-fade-up grid-cols-2 gap-3", COLS[links.length])}>
        {links.map((l, i) => (
          <Link
            key={l.href}
            href={l.href}
            className={cn(
              "group flex min-w-0 items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-card ring-1 transition hover:-translate-y-px hover:shadow-pop",
              l.hot ? "ring-[#25d366]/50" : "ring-line/80 hover:ring-brand-200",
              // An odd last link fills the row on phones
              links.length % 2 === 1 && i === links.length - 1 && "col-span-2 sm:col-span-1"
            )}
          >
            <span className={cn("relative grid size-10 shrink-0 place-items-center rounded-xl shadow-sm", l.tile)}>
              <l.icon className="size-[18px]" />
              {!!l.count && (
                <span className="num absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-5 text-white ring-2 ring-white">
                  {l.count > 99 ? "99+" : l.count}
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-body group-hover:text-brand-700">{l.label}</span>
              <span className={cn("block truncate text-xs", l.hot ? "font-semibold text-emerald-700" : "text-muted")}>{l.sub}</span>
            </span>
            <ChevronRight className="hidden size-4 shrink-0 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600 md:block" />
          </Link>
        ))}
      </nav>

      <MovementBoard studentHref="/staff/students" path="/staff" params={await searchParams} summary />
    </>
  );
}
