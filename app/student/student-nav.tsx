"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, CalendarDays, DoorOpen, House, QrCode, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStudentServiceWorker } from "@/components/student-pwa";
import { BRAND } from "@/lib/brand";

const tabs = [
  { href: "/student", label: "Home", icon: House },
  { href: "/student/meals", label: "Meals", icon: CalendarDays },
  { href: "/student/qr", label: "Meal QR", icon: QrCode, primary: true },
  { href: "/student/leave", label: "Leave", icon: DoorOpen },
  { href: "/student/profile", label: "Profile", icon: UserRound },
];

const isActive = (pathname: string, href: string) => (href === "/student" ? pathname === href : pathname.startsWith(href));

/** Top bar: app mark and college, alerts bell and avatar. Turns frosted once the page scrolls. */
export function StudentTopBar({ college, initials, unread, photo }: { college: string; initials: string; unread: number; photo?: string | null }) {
  const pathname = usePathname();
  const dark = pathname.startsWith("/student/qr");
  const [scrolled, setScrolled] = useState(false);

  // Each tab opens at the top, like switching tabs in a phone app
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 6);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-20 pt-[calc(env(safe-area-inset-top)/0.875)] transition-[background-color,box-shadow,backdrop-filter] duration-300",
        scrolled && (dark ? "bg-ink-950/80 shadow-[0_1px_0_rgb(255_255_255/0.06)] backdrop-blur-xl" : "bg-canvas/80 shadow-[0_1px_0_rgb(60_20_120/0.08)] backdrop-blur-xl")
      )}
    >
      <div className="flex h-14 items-center gap-2.5 px-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BRAND.logo} alt={BRAND.short} className="size-9 shrink-0 rounded-[11px] shadow-sm" />
        <div className="min-w-0 flex-1 leading-tight" title={college}>
          <p className={cn("line-clamp-2 font-display text-[13.5px] font-semibold leading-[1.15]", dark ? "text-white" : "text-ink-900")}>{BRAND.name}</p>
          <p className={cn("truncate text-[10.5px] font-medium", dark ? "text-white/55" : "text-muted")}>Hostel</p>
        </div>
        <Link
          href="/student/alerts"
          aria-label={`Alerts${unread ? ` (${unread} new)` : ""}`}
          className={cn(
            "relative grid size-10 place-items-center rounded-full transition active:scale-90",
            dark ? "bg-white/10 text-white" : "bg-white text-ink-700 shadow-sm ring-1 ring-line"
          )}
        >
          <Bell className="size-[18px]" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-canvas">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Link>
        <Link
          href="/student/profile"
          aria-label="Profile"
          className="grid size-10 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-[13px] font-bold text-white shadow-md shadow-brand-600/30 ring-2 ring-white transition active:scale-90"
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" className="size-full object-cover" />
          ) : (
            initials
          )}
        </Link>
      </div>
    </header>
  );
}

/** Full-screen backdrop behind pages that need one (the dark Meal QR screen). */
export function StudentBackdrop() {
  const pathname = usePathname();
  if (!pathname.startsWith("/student/qr")) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-0 bg-ink-950" aria-hidden>
      <div className="absolute -left-24 -top-20 size-[420px] rounded-full bg-brand-600/35 blur-[110px]" />
      <div className="absolute -right-24 top-1/3 size-80 rounded-full bg-saffron-400/15 blur-[100px]" />
      <div className="dots absolute inset-0 opacity-50 [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
    </div>
  );
}

/** Floating dark tab bar with a raised Meal QR button in the middle. */
export function StudentTabBar() {
  const pathname = usePathname();
  // Offline support and installability for the student app
  useStudentServiceWorker();

  return (
    <nav className="fixed bottom-0 left-1/2 z-30 w-full max-w-[440px] -translate-x-1/2 px-3 pb-[calc(env(safe-area-inset-bottom)/0.875_+_10px)]" aria-label="Student app">
      <ul className="grid grid-cols-5 items-center rounded-[28px] bg-ink-950/92 px-1.5 py-1.5 shadow-[0_18px_40px_-12px_rgb(15_7_24/0.65)] ring-1 ring-white/10 backdrop-blur-xl">
        {tabs.map(({ href, label, icon: Icon, primary }) => {
          const active = isActive(pathname, href);
          if (primary)
            return (
              <li key={href} className="flex justify-center">
                <Link
                  href={href}
                  aria-label={label}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "-mt-8 grid size-[60px] place-items-center rounded-[22px] ring-[6px] transition active:scale-90",
                    active
                      ? "bg-saffron-400 text-ink-950 shadow-[0_10px_26px_-6px] shadow-saffron-400/60 ring-ink-950"
                      : "bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-[0_10px_26px_-6px] shadow-brand-500/70 ring-canvas"
                  )}
                >
                  <Icon className="size-[26px]" strokeWidth={2.2} />
                </Link>
              </li>
            );
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn("flex flex-col items-center gap-1 rounded-[20px] py-2 transition active:scale-90", active ? "text-white" : "text-white/45")}
              >
                <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors", active && "bg-white/12")}>
                  <Icon className="size-[20px]" strokeWidth={active ? 2.4 : 2} />
                </span>
                <span className={cn("text-[10.5px] font-semibold", active && "text-saffron-300")}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
