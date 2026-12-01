import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BedDouble,
  Bell,
  Boxes,
  Building2,
  DatabaseBackup,
  DoorOpen,
  History,
  ListChecks,
  MoonStar,
  Package,
  Scale,
  Settings,
  ShieldCheck,
  UserPlus,
  Users,
  UtensilsCrossed,
  Wrench,
} from "lucide-react";
import { query, queryOne } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { getAccess } from "@/lib/rbac";
import { allows, MODULE, modulesFor, type ModuleKey } from "@/lib/rbac-catalog";
import { formatDate, pct } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { Avatar, EmptyState, Progress, StatCard } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MealStatCards } from "@/components/meal-stats";
import { KitchenSummary } from "@/components/kitchen-summary";
import { mealStats } from "@/lib/serving";
import { currentMeal, getMeals, localDate } from "@/lib/meals";

export const metadata: Metadata = { title: "Dashboard" };

/** Where each screen opens from the Admin Console (the "Your screens" shortcuts of limited roles). */
const SCREEN: Partial<Record<ModuleKey, { href: string; icon: React.ComponentType<{ className?: string }>; tint: string }>> = {
  students: { href: "/admin/students", icon: Users, tint: "from-violet-400 to-fuchsia-600" },
  rooms: { href: "/admin/rooms", icon: BedDouble, tint: "from-sky-400 to-blue-600" },
  leave: { href: "/admin/leave", icon: DoorOpen, tint: "from-amber-300 to-orange-500" },
  complaints: { href: "/admin/complaints", icon: Wrench, tint: "from-rose-400 to-pink-600" },
  headcount: { href: "/admin/headcount", icon: MoonStar, tint: "from-indigo-400 to-violet-600" },
  meals: { href: "/admin/meals", icon: UtensilsCrossed, tint: "from-orange-300 to-rose-500" },
  inventory: { href: "/canteen/inventory", icon: Package, tint: "from-teal-400 to-emerald-600" },
  waste: { href: "/canteen/waste", icon: Scale, tint: "from-lime-400 to-green-600" },
  hostel: { href: "/admin/hostel", icon: Building2, tint: "from-brand-400 to-brand-700" },
  assets: { href: "/asset", icon: Boxes, tint: "from-amber-300 to-yellow-600" },
  users: { href: "/admin/users", icon: ShieldCheck, tint: "from-ink-600 to-ink-900" },
  notifications: { href: "/admin/notifications", icon: Bell, tint: "from-sky-400 to-cyan-600" },
  reports: { href: "/admin/reports", icon: BarChart3, tint: "from-fuchsia-400 to-purple-600" },
  masters: { href: "/admin/masters", icon: ListChecks, tint: "from-emerald-400 to-teal-600" },
  audit: { href: "/admin/audit", icon: History, tint: "from-stone-400 to-stone-600" },
  backups: { href: "/admin/backups", icon: DatabaseBackup, tint: "from-blue-400 to-indigo-600" },
  settings: { href: "/admin/settings", icon: Settings, tint: "from-slate-400 to-slate-600" },
};

const BLOCK_TILES = [
  "from-brand-400 to-brand-700 shadow-brand-500/30",
  "from-sky-400 to-blue-600 shadow-sky-500/30",
  "from-rose-400 to-pink-600 shadow-rose-500/30",
  "from-amber-300 to-orange-500 shadow-amber-500/30",
  "from-violet-400 to-fuchsia-600 shadow-violet-500/30",
  "from-teal-400 to-emerald-600 shadow-teal-500/30",
];

export default async function AdminDashboard() {
  const session = await requireRole("admin");
  // Each part of the dashboard shows only when the role may open the screen behind it
  const access = await getAccess();
  const may = (m: ModuleKey, act: "view" | "add" | "edit" = "view") => allows(access, m, act);
  const screens = access && !access.full ? modulesFor("admin").filter((m) => may(m.key) && SCREEN[m.key]) : [];

  const [totals, blocks, recent, attention] = await Promise.all([
    queryOne<{ residents: number; beds: number; occupied: number; maintenance: number; rooms: number; unallocated: number; veg: number }>(
      `SELECT
         (SELECT COUNT(*) FROM students WHERE status IN ('active','on_leave')) AS residents,
         (SELECT COUNT(*) FROM beds bd JOIN rooms r ON r.id = bd.room_id WHERE r.status = 'active' AND bd.bed_no <= r.capacity) AS beds,
         (SELECT COUNT(*) FROM room_allocations WHERE end_date IS NULL) AS occupied,
         (SELECT COUNT(*) FROM rooms WHERE status <> 'active') AS maintenance,
         (SELECT COUNT(*) FROM rooms) AS rooms,
         (SELECT COUNT(*) FROM students s WHERE s.status IN ('active','on_leave')
            AND NOT EXISTS (SELECT 1 FROM room_allocations ra WHERE ra.student_id = s.id AND ra.end_date IS NULL)) AS unallocated,
         (SELECT COUNT(*) FROM students WHERE status IN ('active','on_leave') AND food_preference = 'veg') AS veg`
    ),
    query<{ id: number; name: string; code: string; gender: string; beds: number; occupied: number; rooms: number; full_rooms: number }>(
      `SELECT b.id, b.name, b.code, b.gender,
              (SELECT COUNT(*) FROM beds bd JOIN rooms r ON r.id = bd.room_id WHERE r.block_id = b.id AND r.status='active' AND bd.bed_no <= r.capacity) AS beds,
              (SELECT COUNT(*) FROM room_allocations ra JOIN rooms r ON r.id = ra.room_id WHERE r.block_id = b.id AND ra.end_date IS NULL) AS occupied,
              (SELECT COUNT(*) FROM rooms r WHERE r.block_id = b.id) AS rooms,
              (SELECT COUNT(*) FROM rooms r WHERE r.block_id = b.id AND r.status='active'
                  AND (SELECT COUNT(*) FROM room_allocations ra WHERE ra.room_id = r.id AND ra.end_date IS NULL) >= r.capacity) AS full_rooms
         FROM blocks b WHERE b.is_active = 1 ORDER BY b.code`
    ),
    query<{ id: number; student_id: number; full_name: string; room_number: string; bed_no: number; start_date: string; end_date: string | null; end_reason: string | null; created_at: string }>(
      `SELECT ra.id, s.id AS student_id, s.full_name, r.room_number, bd.bed_no, ra.start_date, ra.end_date, ra.end_reason, ra.created_at
         FROM room_allocations ra
         JOIN students s ON s.id = ra.student_id
         JOIN rooms r ON r.id = ra.room_id
         JOIN beds bd ON bd.id = ra.bed_id
        ORDER BY GREATEST(ra.created_at, COALESCE(ra.end_date, '1970-01-01')) DESC, ra.id DESC
        LIMIT 6`
    ),
    query<{ id: number; full_name: string; reg_no: string; joined_on: string }>(
      `SELECT s.id, s.full_name, s.reg_no, s.joined_on FROM students s
        WHERE s.status IN ('active','on_leave')
          AND NOT EXISTS (SELECT 1 FROM room_allocations ra WHERE ra.student_id = s.id AND ra.end_date IS NULL)
        ORDER BY s.joined_on DESC LIMIT 5`
    ),
  ]);

  const [todayMeals, mealList, leaveStats] = await Promise.all([
    mealStats(localDate()),
    getMeals(),
    queryOne<{ pending: number; out: number; late: number; whatsapp: number; c_new: number; c_open: number; c_done: number; c_urgent: number }>(
      `SELECT (SELECT COUNT(*) FROM leave_requests WHERE status = 'pending' OR (status = 'approved' AND ext_status = 'pending')) AS pending,
              (SELECT COUNT(*) FROM students WHERE out_since IS NOT NULL) AS \`out\`,
              (SELECT COUNT(*) FROM students s JOIN movements m ON m.id = (SELECT id FROM movements WHERE student_id = s.id AND direction = 'out' ORDER BY moved_at DESC, id DESC LIMIT 1)
                 JOIN leave_requests l ON l.id = m.leave_id WHERE s.out_since IS NOT NULL AND l.to_at < NOW()) AS late,
              (SELECT COUNT(*) FROM notifications WHERE channel = 'whatsapp' AND status = 'manual') AS whatsapp,
              (SELECT COUNT(*) FROM complaints WHERE status = 'submitted') AS c_new,
              (SELECT COUNT(*) FROM complaints WHERE status IN ('in_review','assigned','in_progress')) AS c_open,
              (SELECT COUNT(*) FROM complaints WHERE status = 'resolved') AS c_done,
              (SELECT COUNT(*) FROM complaints WHERE status IN ('submitted','in_review','assigned','in_progress') AND priority = 'urgent') AS c_urgent`
    ),
  ]);
  const liveMeal = currentMeal(mealList);
  const t = totals!;
  const vacant = Math.max(0, t.beds - t.occupied);
  const occupancy = pct(t.occupied, t.beds);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = session.name.split(" ")[0];

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="hero-mesh isolate relative animate-fade-up overflow-clip rounded-[28px] px-6 py-7 text-white sm:px-8 sm:py-9 shadow-[0_24px_50px_-24px] shadow-brand-900/50"><div className="mesh-grid pointer-events-none absolute inset-0 -z-10" aria-hidden /><div className="pointer-events-none absolute -right-10 -top-16 -z-10 size-56 rounded-full bg-white/10 blur-3xl" aria-hidden />
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-sm font-medium text-ink-300">{greeting}, {firstName}</p>
            <h1 className="mt-2 max-w-xl font-display text-3xl font-medium leading-tight tracking-tight sm:text-[40px]">
              <span className="num text-saffron-300">{t.residents}</span> students live in the hostel,{" "}
              <span className="underline decoration-saffron-400 decoration-4 underline-offset-[10px]">{occupancy}% of beds</span> are filled.
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {may("students", "add") && (
              <LinkButton href="/admin/students/new" variant="secondary" className="border-transparent">
                <UserPlus className="size-4" /> Add student
              </LinkButton>
            )}
            {may("rooms", "edit") && (
              <LinkButton href="/admin/rooms" className="bg-saffron-400 text-ink-900 hover:bg-saffron-300">
                <BedDouble className="size-4" /> Allocate rooms
              </LinkButton>
            )}
          </div>
        </div>
        <div className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full border border-white/[0.07]" />
        <div className="pointer-events-none absolute -right-4 -top-8 size-44 rounded-full border border-white/[0.07]" />
      </section>

      {screens.length > 0 && (
        <section>
          <div className="mb-3">
            <h2 className="font-display text-xl font-semibold text-ink-900">Your screens</h2>
            <p className="text-sm text-muted">What the {access!.roleName} role can open.</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {screens.map((m) => {
              const sc = SCREEN[m.key]!;
              const Icon = sc.icon;
              const acts = access!.perms[m.key] ?? [];
              return (
                <Link key={m.key} href={sc.href} className="group">
                  <Card className="flex h-full items-center gap-3 px-4 py-3.5 transition group-hover:-translate-y-0.5 group-hover:shadow-pop">
                    <span className={`grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-md ${sc.tint}`}>
                      <Icon className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-body">{MODULE[m.key].label}</span>
                      <span className="block truncate text-xs text-muted">{acts.length === 1 ? "View only" : acts.map((a) => a[0].toUpperCase() + a.slice(1)).join(" · ")}</span>
                    </span>
                    <ArrowRight className="ml-auto size-4 shrink-0 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* KPIs */}
      <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Residents" value={t.residents} sub={`${t.veg} veg · ${t.residents - t.veg} non-veg`} icon={<Users className="size-[18px]" />} accent="violet" />
        <StatCard label="Beds occupied" value={t.occupied} sub={`of ${t.beds} usable beds`} icon={<BedDouble className="size-[18px]" />} accent="sky" />
        <StatCard label="Vacant beds" value={vacant} sub="Ready to allocate" icon={<DoorOpen className="size-[18px]" />} accent="emerald" />
        <StatCard label="Rooms unavailable" value={t.maintenance} sub={`of ${t.rooms} rooms (maintenance / blocked)`} icon={<Wrench className="size-[18px]" />} accent="rose" />
      </section>

      {may("meals") && <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-ink-900">Meals today</h2>
          <LinkButton href="/admin/meals" variant="ghost" size="sm">Details <ArrowRight className="size-3.5" /></LinkButton>
        </div>
        <MealStatCards stats={todayMeals} currentCode={liveMeal?.code} />
      </section>}

      {(may("inventory") || may("waste")) && (
        <section>
          <h2 className="mb-3 font-display text-xl font-semibold text-ink-900">Kitchen</h2>
          <KitchenSummary />
        </section>
      )}

      {(may("rooms") || may("students")) && <section className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        {/* Occupancy by block */}
        {may("rooms") && <Card>
          <CardHeader
            title="Occupancy by block"
            description="Filled beds against usable beds in each block"
            action={may("hostel") && <LinkButton href="/admin/hostel" variant="ghost" size="sm">Manage <ArrowRight className="size-3.5" /></LinkButton>}
          />
          <div className="divide-y divide-line">
            {blocks.length === 0 && (
              <EmptyState icon={<Building2 className="size-6" />} title="No blocks yet" description="Create your first hostel block to start adding rooms." action={may("hostel", "add") && <LinkButton href="/admin/hostel">Set up hostel</LinkButton>} />
            )}
            {blocks.map((b, i) => {
              const p = pct(b.occupied, b.beds);
              return (
                <Link key={b.id} href={`/admin/rooms?block=${b.id}`} className="flex items-center gap-4 px-5 py-4 transition hover:bg-canvas/60">
                  <span className={`grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br font-display text-lg font-semibold text-white shadow-lg ${BLOCK_TILES[i % BLOCK_TILES.length]}`}>{b.code}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <p className="truncate font-semibold text-body">{b.name}</p>
                      <p className="num text-lg font-semibold text-ink-900">{p}%</p>
                    </div>
                    <Progress value={p} tone={p >= 95 ? "rose" : p >= 80 ? "saffron" : "brand"} className="mt-2" />
                    <p className="mt-1.5 text-xs text-muted">
                      {b.occupied} / {b.beds} beds · {b.rooms} rooms · {b.full_rooms} full · <span className="capitalize">{b.gender}</span>
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </Card>}

        {/* Needs attention */}
        {may("students") && <Card>
          <CardHeader
            title="Waiting for a room"
            description={t.unallocated ? `${t.unallocated} resident${t.unallocated > 1 ? "s" : ""} without a bed` : "Every resident has a bed"}
            action={t.unallocated ? <Badge tone="amber" dot>{t.unallocated}</Badge> : <Badge tone="green" dot>All set</Badge>}
          />
          {attention.length === 0 ? (
            <EmptyState icon={<BedDouble className="size-6" />} title="Nobody is waiting" description="New students without a room will appear here." />
          ) : (
            <ul className="divide-y divide-line">
              {attention.map((s) => (
                <li key={s.id}>
                  <Link href={`/admin/students/${s.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-canvas/60">
                    <Avatar name={s.full_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-body">{s.full_name}</p>
                      <p className="text-xs text-muted">{s.reg_no} · joined {formatDate(s.joined_on)}</p>
                    </div>
                    <span className="text-xs font-semibold text-brand-600">Allocate →</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>}
      </section>}

      <section className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        {may("students") && <Card>
          <CardHeader title="Recent room activity" description="Latest allocations, transfers and move-outs" />
          {recent.length === 0 ? (
            <EmptyState title="No activity yet" />
          ) : (
            <ul className="divide-y divide-line">
              {recent.map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                  <Avatar name={a.full_name} size="sm" />
                  <p className="min-w-0 flex-1 truncate text-sm">
                    <Link href={`/admin/students/${a.student_id}`} className="font-semibold text-body hover:underline">{a.full_name}</Link>{" "}
                    {a.end_date ? (
                      <span className="text-muted">left room {a.room_number} · {a.end_reason}</span>
                    ) : (
                      <span className="text-muted">moved into room {a.room_number}, bed {a.bed_no}</span>
                    )}
                  </p>
                  <span className="shrink-0 text-xs text-muted">{formatDate(a.end_date ?? a.start_date, { day: "numeric", month: "short" })}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>}

        <div className="space-y-6">
        {may("leave") && <Card className="overflow-hidden">
          <CardHeader title="Leave & movement" description="Requests to decide and students outside the hostel" action={<LinkButton href="/admin/leave" variant="ghost" size="sm">Open <ArrowRight className="size-3.5" /></LinkButton>} />
          <ul className="grid grid-cols-3 gap-px bg-line">
            {[
              { label: "To decide", value: leaveStats?.pending ?? 0, href: "/admin/leave?tab=pending", tone: "text-amber-600", bg: "from-amber-50" },
              { label: "Out now", value: leaveStats?.out ?? 0, href: "/admin/leave?tab=out", tone: "text-violet-600", bg: "from-violet-50" },
              { label: "Late back", value: leaveStats?.late ?? 0, href: "/admin/leave?tab=out", tone: leaveStats?.late ? "text-rose-600" : "text-ink-900", bg: "from-rose-50" },
            ].map((t) => (
              <li key={t.label} className="bg-white">
                <Link href={t.href} className={`block bg-gradient-to-b to-white p-4 transition hover:brightness-[0.98] ${t.bg}`}>
                  <p className={`num text-3xl font-semibold ${t.tone}`}>{t.value}</p>
                  <p className="text-xs font-semibold text-muted">{t.label}</p>
                </Link>
              </li>
            ))}
          </ul>
          <div className="border-t border-line px-5 py-3 text-xs text-muted">
            {leaveStats?.whatsapp && may("notifications") ? (
              <Link href="/admin/notifications" className="font-semibold text-brand-700">
                {leaveStats.whatsapp} WhatsApp message{leaveStats.whatsapp > 1 ? "s" : ""} waiting to be sent →
              </Link>
            ) : (
              "No WhatsApp messages waiting."
            )}
          </div>
        </Card>}

        {may("complaints") && <Card className="overflow-hidden">
          <CardHeader title="Complaints" description="Problems students reported from the app" action={<LinkButton href="/admin/complaints" variant="ghost" size="sm">Open <ArrowRight className="size-3.5" /></LinkButton>} />
          <ul className="grid grid-cols-3 gap-px bg-line">
            {[
              { label: "New", value: leaveStats?.c_new ?? 0, href: "/admin/complaints?tab=new", tone: "text-sky-600", bg: "from-sky-50" },
              { label: "In progress", value: leaveStats?.c_open ?? 0, href: "/admin/complaints?tab=active", tone: "text-amber-600", bg: "from-amber-50" },
              { label: "Awaiting student", value: leaveStats?.c_done ?? 0, href: "/admin/complaints?tab=done", tone: "text-emerald-600", bg: "from-emerald-50" },
            ].map((t) => (
              <li key={t.label} className="bg-white">
                <Link href={t.href} className={`block bg-gradient-to-b to-white p-4 transition hover:brightness-[0.98] ${t.bg}`}>
                  <p className={`num text-3xl font-semibold ${t.tone}`}>{t.value}</p>
                  <p className="text-xs font-semibold text-muted">{t.label}</p>
                </Link>
              </li>
            ))}
          </ul>
          <div className="border-t border-line px-5 py-3 text-xs text-muted">
            {leaveStats?.c_urgent ? (
              <Link href="/admin/complaints?tab=all&urgent=1" className="font-semibold text-rose-600">
                {leaveStats.c_urgent} urgent complaint{leaveStats.c_urgent > 1 ? "s" : ""} still open →
              </Link>
            ) : (
              "No urgent complaints open."
            )}
          </div>
        </Card>}
        </div>
      </section>
    </div>
  );
}
