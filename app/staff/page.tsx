import type { Metadata } from "next";
import { AlertTriangle, DoorOpen, Home, MessageCircle } from "lucide-react";
import { can, requirePage } from "@/lib/rbac";
import { queryOne } from "@/lib/db";
import { formatDate } from "@/lib/utils";
import { MovementBoard } from "@/components/movement-board";
import { UnplannedExit } from "@/components/movement-forms";
import { LinkButton } from "@/components/ui/button";
import { searchResidentsAction } from "@/app/leave-actions";

export const metadata: Metadata = { title: "Gate" };

export default async function StaffHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { session } = await requirePage("leave");
  const canGate = await can("leave", "add");
  const stats = await queryOne<{ out: number; late: number; due: number; whatsapp: number }>(
    `SELECT (SELECT COUNT(*) FROM students WHERE out_since IS NOT NULL) AS \`out\`,
            (SELECT COUNT(*) FROM students s JOIN movements m ON m.id = (SELECT id FROM movements WHERE student_id = s.id AND direction = 'out' ORDER BY moved_at DESC, id DESC LIMIT 1)
               JOIN leave_requests l ON l.id = m.leave_id WHERE s.out_since IS NOT NULL AND l.to_at < NOW()) AS late,
            (SELECT COUNT(*) FROM leave_requests l JOIN students s ON s.id = l.student_id
              WHERE l.status = 'approved' AND s.out_since IS NULL AND DATE(l.from_at) <= CURDATE() AND NOT EXISTS (SELECT 1 FROM movements m WHERE m.leave_id = l.id)) AS due,
            (SELECT COUNT(*) FROM notifications WHERE channel = 'whatsapp' AND status = 'manual') AS whatsapp`
  );
  const tiles = [
    { icon: DoorOpen, label: "Due to leave", value: stats?.due ?? 0, tone: "bg-gradient-to-br from-sky-300 to-blue-600 text-white shadow-lg shadow-sky-900/30" },
    { icon: Home, label: "Outside now", value: stats?.out ?? 0, tone: "bg-gradient-to-br from-amber-300 to-orange-500 text-white shadow-lg shadow-orange-900/30" },
    { icon: AlertTriangle, label: "Late back", value: stats?.late ?? 0, tone: stats?.late ? "bg-gradient-to-br from-rose-400 to-pink-600 text-white shadow-lg shadow-rose-900/30" : "bg-white/15 text-white/70" },
  ];

  return (
    <div className="space-y-6">
      <section className="hero-mesh isolate relative animate-fade-up overflow-clip rounded-[28px] p-6 text-white sm:p-8 shadow-[0_24px_50px_-24px] shadow-brand-900/50"><div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden /><div className="pointer-events-none absolute -right-10 -top-16 -z-10 size-56 rounded-full bg-white/10 blur-3xl" aria-hidden />
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-sm text-ink-300">Hello, {session.name.split(" ")[0]}</p>
            <h1 className="mt-2 font-display text-3xl font-medium tracking-tight sm:text-4xl">
              Gate <span className="text-saffron-300">in &amp; out</span>
            </h1>
            <p className="mt-2 max-w-lg text-sm text-ink-300">
              {formatDate(new Date().toISOString().slice(0, 10), { weekday: "long", day: "numeric", month: "long" })} · Record every student who leaves or comes back. Parents are told automatically.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canGate && <UnplannedExit search={searchResidentsAction} />}
            {Number(stats?.whatsapp) > 0 && (
              <LinkButton href="/staff/whatsapp" className="bg-saffron-400 text-ink-900 hover:bg-saffron-300">
                <MessageCircle className="size-4" /> {stats?.whatsapp} WhatsApp to send
              </LinkButton>
            )}
          </div>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-3">
          {tiles.map(({ icon: Icon, label, value, tone }) => (
            <div key={label} className="rounded-2xl bg-white/[0.1] p-4 ring-1 ring-white/15 backdrop-blur">
              <span className={`grid size-9 place-items-center rounded-xl ${tone}`}>
                <Icon className="size-4" />
              </span>
              <p className="num mt-3 text-3xl font-semibold">{value}</p>
              <p className="text-xs font-semibold text-ink-300">{label}</p>
            </div>
          ))}
        </div>
      </section>
      <MovementBoard studentHref="/staff/students" path="/staff" params={await searchParams} />
    </div>
  );
}
