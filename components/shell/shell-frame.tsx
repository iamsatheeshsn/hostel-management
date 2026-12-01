"use client";

import { userPhotoUrl } from "@/components/student-photo";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  BarChart3,
  BedDouble,
  Bell,
  Boxes,
  Building2,
  CalendarDays,
  ClipboardCheck,
  DatabaseBackup,
  DoorOpen,
  History,
  Home,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  MoonStar,
  Package,
  PackagePlus,
  QrCode,
  Scale,
  Settings,
  Settings2,
  ShieldCheck,
  Tags,
  Users,
  UtensilsCrossed,
  Wrench,
  X,
} from "lucide-react";
import type { Role } from "@/lib/session";
import { allows, deniedMessage, type Access, type Act, type ModuleKey } from "@/lib/rbac-catalog";
import { cn, initials } from "@/lib/utils";
import { BRAND } from "@/lib/brand";

type Item = { label: string; href?: string; icon: React.ComponentType<{ className?: string }>; soon?: boolean; /** Shown only when the role has this permission */ module?: ModuleKey; act?: Act };
type Group = { title?: string; items: Item[] };

const NAV: Record<Role, Group[]> = {
  admin: [
    { items: [{ label: "Dashboard", href: "/admin", icon: LayoutDashboard }] },
    {
      title: "Residents",
      items: [
        { label: "Students", href: "/admin/students", icon: Users, module: "students" },
        { label: "Rooms & Allocation", href: "/admin/rooms", icon: BedDouble, module: "rooms" },
        { label: "Leave & Movement", href: "/admin/leave", icon: DoorOpen, module: "leave" },
        { label: "Complaints", href: "/admin/complaints", icon: Wrench, module: "complaints" },
      ],
    },
    {
      title: "Food",
      items: [
        { label: "Night Headcount", href: "/admin/headcount", icon: MoonStar, module: "headcount" },
        { label: "Meals", href: "/admin/meals", icon: UtensilsCrossed, module: "meals" },
        { label: "Inventory", href: "/canteen/inventory", icon: Package, module: "inventory" },
        { label: "Food Waste", href: "/canteen/waste", icon: Scale, module: "waste" },
      ],
    },
    {
      title: "Administration",
      items: [
        { label: "Hostel Setup", href: "/admin/hostel", icon: Building2, module: "hostel" },
        { label: "Assets", href: "/asset", icon: Boxes, module: "assets" },
        { label: "Staff & Users", href: "/admin/users", icon: ShieldCheck, module: "users" },
        { label: "Notifications", href: "/admin/notifications", icon: Bell, module: "notifications" },
        { label: "Reports", href: "/admin/reports", icon: BarChart3, module: "reports" },
        { label: "Masters", href: "/admin/masters", icon: ListChecks, module: "masters" },
        { label: "Activity Log", href: "/admin/audit", icon: History, module: "audit" },
        { label: "Backups", href: "/admin/backups", icon: DatabaseBackup, module: "backups" },
        { label: "Settings", href: "/admin/settings", icon: Settings, module: "settings" },
      ],
    },
  ],
  warden: [
    { items: [{ label: "Night Round", href: "/warden", icon: MoonStar, module: "headcount" }] },
    {
      title: "Duties",
      items: [

        { label: "Check-out / Check-in", href: "/warden/movement", icon: DoorOpen, module: "leave" },
        { label: "Complaints", href: "/warden/complaints", icon: Wrench, module: "complaints" },
        { label: "WhatsApp to send", href: "/warden/whatsapp", icon: MessageCircle, module: "whatsapp" },
        { label: "Alerts", href: "/warden/alerts", icon: Bell },
      ],
    },
  ],
  canteen: [
    { items: [{ label: "Home", href: "/canteen", icon: Home }] },
    {
      title: "Canteen",
      items: [
        { label: "Meal Scanner", href: "/canteen/scan", icon: QrCode, module: "scanner" },
        { label: "Inventory", href: "/canteen/inventory", icon: Package, module: "inventory" },
        { label: "Food Waste", href: "/canteen/waste", icon: Scale, module: "waste" },
        { label: "Weekly Menu", href: "/canteen/menu", icon: UtensilsCrossed, module: "meals" },
      ],
    },
  ],
  staff: [
    { items: [{ label: "Gate: In / Out", href: "/staff", icon: DoorOpen, module: "leave" }] },
    {
      title: "Hostel",
      items: [
        { label: "Students", href: "/staff/students", icon: Users, module: "students" },
        { label: "Rooms", href: "/staff/rooms", icon: BedDouble, module: "rooms" },
      ],
    },
    {
      title: "Parents",
      items: [
        { label: "WhatsApp to send", href: "/staff/whatsapp", icon: MessageCircle, module: "whatsapp" },
        { label: "Alerts", href: "/staff/alerts", icon: Bell },
      ],
    },
  ],
  asset: [
    { items: [{ label: "Dashboard", href: "/asset", icon: LayoutDashboard, module: "assets" }] },
    {
      title: "Assets",
      items: [
        { label: "Asset register", href: "/asset/items", icon: Boxes, module: "assets" },
        { label: "Add assets", href: "/asset/new", icon: PackagePlus, module: "assets", act: "add" },
        { label: "Locations", href: "/asset/locations", icon: MapPin, module: "assets" },
        { label: "Print labels", href: "/asset/labels", icon: Tags, module: "assets" },
      ],
    },
    { title: "Setup", items: [{ label: "Types & places", href: "/asset/setup", icon: Settings2, module: "assets", act: "edit" }] },
  ],
  parent: [
    { items: [{ label: "Home", href: "/parent", icon: Home }] },
    {
      title: "My child",
      items: [
        { label: "Leave Requests", href: "/parent/leave", icon: ClipboardCheck },
        { label: "Meals", href: "/parent/meals", icon: UtensilsCrossed },
        { label: "Alerts", href: "/parent/alerts", icon: Bell },
      ],
    },
  ],
  student: [{ items: [{ label: "Home", href: "/student", icon: Home }] }],
};

const ROLE_NAME: Record<Role, string> = {
  admin: "Administrator",
  warden: "Warden",
  canteen: "Canteen",
  staff: "Hostel Staff",
  asset: "Asset Manager",
  student: "Student",
  parent: "Parent",
};

function isActive(pathname: string, href: string) {
  const root = Object.values({ a: "/admin", w: "/warden", c: "/canteen", h: "/staff", m: "/asset", p: "/parent", s: "/student" }).includes(href);
  return root ? pathname === href : pathname === href || pathname.startsWith(href + "/");
}

/** A different colour for each menu icon, so the sidebar reads at a glance. */
const ICON_TINTS = [
  "bg-sky-400/15 text-sky-300",
  "bg-emerald-400/15 text-emerald-300",
  "bg-amber-400/15 text-amber-300",
  "bg-rose-400/15 text-rose-300",
  "bg-violet-400/15 text-violet-300",
  "bg-teal-400/15 text-teal-300",
  "bg-orange-400/15 text-orange-300",
  "bg-fuchsia-400/15 text-fuchsia-300",
  "bg-lime-400/15 text-lime-300",
  "bg-indigo-400/15 text-indigo-300",
  "bg-cyan-400/15 text-cyan-300",
  "bg-pink-400/15 text-pink-300",
];

const PORTAL_LABEL: Record<Role, string> = {
  admin: "Admin Console",
  warden: "Warden Desk",
  canteen: "Canteen Kitchen",
  staff: "Staff Desk",
  asset: "Asset Desk",
  student: "Student App",
  parent: "Parent App",
};

function Brand({ college, role }: { college: string; role: Role }) {
  return (
    <div className="px-2">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BRAND.logo} alt={BRAND.short} className="size-12 shrink-0 rounded-2xl shadow-lg shadow-black/40 ring-1 ring-white/15" />
        <div className="min-w-0 leading-tight">
          <p className="font-display text-[15px] font-semibold leading-[1.15] tracking-tight text-white" title={college}>
            {BRAND.name}
          </p>
          <p className="mt-0.5 truncate text-[11px] font-medium text-white/55">Hostel Management</p>
        </div>
      </div>
      <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-saffron-300 ring-1 ring-white/10">
        <span className="size-1.5 rounded-full bg-saffron-400" />
        {PORTAL_LABEL[role]}
      </p>
    </div>
  );
}

function Sidebar({ role, college, access, onNavigate }: { role: Role; college: string; access?: Access | null; onNavigate?: () => void }) {
  const pathname = usePathname();
  let n = 0;
  // Staff roles see only the screens their permissions allow
  const groups = NAV[role]
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.module || !access || allows(access, i.module, i.act ?? "view")) }))
    .filter((g) => g.items.length);
  return (
    <div className="sidebar-mesh relative flex h-full flex-col overflow-clip px-3 py-5">
      <div className="dots pointer-events-none absolute inset-0 opacity-50 [mask-image:linear-gradient(to_bottom,black,transparent_45%)]" aria-hidden />
      <div className="relative">
        <Brand college={college} role={role} />
      </div>
      <nav className="relative mt-6 flex-1 space-y-5 overflow-y-auto pr-1">
        {groups.map((group, gi) => (
          <div key={gi}>
            {group.title && <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">{group.title}</p>}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const tint = ICON_TINTS[n++ % ICON_TINTS.length];
                const active = item.href ? isActive(pathname, item.href) : false;
                const cls = cn(
                  "group relative flex items-center gap-3 rounded-2xl px-2 py-2 text-[13.5px] font-medium transition",
                  active
                    ? "bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-lg shadow-brand-900/40 ring-1 ring-white/15"
                    : "text-white/70 hover:bg-white/[0.07] hover:text-white",
                  item.soon && "cursor-default opacity-55 hover:bg-transparent"
                );
                const inner = (
                  <>
                    <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl transition", active ? "bg-white/20 text-white" : tint, !active && "group-hover:scale-105")}>
                      <Icon className="size-[17px]" />
                    </span>
                    <span className="flex-1 truncate">{item.label}</span>
                    {active && <span className="mr-1 size-1.5 rounded-full bg-saffron-300 shadow-[0_0_8px] shadow-saffron-300" />}
                    {item.soon && <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white/50">Soon</span>}
                  </>
                );
                return (
                  <li key={item.label}>
                    {item.href && !item.soon ? (
                      <Link href={item.href} className={cls} onClick={onNavigate}>
                        {inner}
                      </Link>
                    ) : (
                      <span className={cls} title="Coming in a later phase">
                        {inner}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}

/** Shown after someone tried a screen or change their role doesn't allow (the server adds ?denied=…). */
function DeniedNotice() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const message = deniedMessage(params.get("denied"));
  if (!message) return null;
  const close = () => {
    const next = new URLSearchParams(params);
    next.delete("denied");
    router.replace(pathname + (next.size ? `?${next}` : ""), { scroll: false });
  };
  return (
    <div role="alert" className="mb-6 flex animate-fade-up items-start gap-3 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-white p-4 shadow-sm">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">
        <ShieldCheck className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-amber-900">Not allowed for your role</p>
        <p className="mt-0.5 text-sm text-amber-800/90">{message}</p>
      </div>
      <button onClick={close} className="grid size-8 place-items-center rounded-lg text-amber-700 hover:bg-amber-100" aria-label="Dismiss">
        <X className="size-4" />
      </button>
    </div>
  );
}

export function ShellFrame({
  role,
  userName,
  college,
  logout,
  unread = 0,
  alertsHref,
  userId,
  photoV,
  access,
  children,
}: {
  role: Role;
  /** The role's permissions (staff portals only) */
  access?: Access | null;
  userName: string;
  /** Signed-in user's id and photo version, for the photo in the top bar. */
  userId?: number;
  photoV?: number | null;
  college: string;
  logout: () => Promise<void>;
  unread?: number;
  alertsHref?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    setOpen(false);
    setMenu(false);
  }, [pathname]);

  const now = new Date();
  const dateLabel = now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div data-portal={role} data-density="compact" className="relative min-h-screen-compact bg-canvas lg:pl-[272px] print:!pl-0">
      {/* Soft colour glow behind the top of every page */}
      <div className="portal-glow pointer-events-none absolute inset-x-0 top-0 h-[420px] print:hidden" aria-hidden />

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[272px] lg:block print:!hidden">
        <Sidebar role={role} college={college} access={access} />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink-950/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[288px] animate-fade-up bg-ink-950 pt-[env(safe-area-inset-top)] shadow-pop">
            <Sidebar role={role} college={college} access={access} onNavigate={() => setOpen(false)} />
            <button
              onClick={() => setOpen(false)}
              className="absolute right-3 top-[calc(1.25rem+env(safe-area-inset-top))] grid size-9 place-items-center rounded-lg text-white/70 hover:bg-white/10"
              aria-label="Close menu"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-20 bg-canvas/75 pt-[env(safe-area-inset-top)] backdrop-blur-xl print:hidden">
        <div className="rainbow-line h-[3px] opacity-80" aria-hidden />
        <div className="flex h-16 items-center gap-3 border-b border-line/70 px-4 sm:px-6 lg:px-8 2xl:px-10">
          <button
            onClick={() => setOpen(true)}
            className="grid size-10 place-items-center rounded-xl bg-white text-ink-700 shadow-sm ring-1 ring-line lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
          <p className="hidden items-center gap-2 rounded-full bg-white/80 py-1.5 pl-1.5 pr-3.5 text-sm font-medium text-body shadow-sm ring-1 ring-line sm:inline-flex">
            <span className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-white">
              <CalendarDays className="size-3.5" />
            </span>
            {dateLabel}
          </p>
          <div className="flex-1" />
          {alertsHref && (
            <Link
              href={alertsHref}
              className="relative grid size-10 place-items-center rounded-xl bg-white text-ink-700 shadow-sm ring-1 ring-line transition hover:text-brand-700 hover:ring-brand-200"
              aria-label={`Alerts${unread ? ` (${unread} new)` : ""}`}
            >
              <Bell className="size-[18px]" />
              {unread > 0 && (
                <span className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-gradient-to-br from-rose-400 to-rose-600 px-1 text-[10px] font-bold text-white shadow-md shadow-rose-500/40 ring-2 ring-canvas">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
          )}
          <div className="relative">
            <button
              onClick={() => setMenu((m) => !m)}
              className="flex items-center gap-3 rounded-2xl py-1.5 pl-1.5 pr-3 transition hover:bg-white hover:shadow-sm"
              aria-haspopup="menu"
              aria-expanded={menu}
            >
              {userId && photoV ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={userPhotoUrl(userId, photoV)} alt="" className="size-9 rounded-xl object-cover shadow-md ring-2 ring-white" />
              ) : (
                <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-xs font-bold text-white shadow-md shadow-brand-600/30">{initials(userName)}</span>
              )}
              <span className="hidden text-left leading-tight sm:block">
                <span className="block text-sm font-semibold text-body">{userName}</span>
                <span className="block text-[11px] font-semibold text-brand-600">{access?.roleName ?? ROLE_NAME[role]}</span>
              </span>
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                <div role="menu" className="absolute right-0 z-20 mt-2 w-56 animate-fade-up overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-pop">
                  <Link href="/account" className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-body hover:bg-canvas">
                    <span className="grid size-7 place-items-center rounded-lg bg-brand-50 text-brand-600">
                      <KeyRound className="size-4" />
                    </span>
                    My photo &amp; password
                  </Link>
                  <form action={logout}>
                    <button className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50">
                      <span className="grid size-7 place-items-center rounded-lg bg-rose-50 text-rose-600">
                        <LogOut className="size-4" />
                      </span>
                      Sign out
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative px-4 py-6 sm:px-6 lg:px-8 lg:py-8 2xl:px-10 print:max-w-none print:p-0">
        <Suspense>
          <DeniedNotice />
        </Suspense>
        {children}
      </main>
    </div>
  );
}
