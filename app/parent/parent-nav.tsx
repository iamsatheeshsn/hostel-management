"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, CalendarCheck, House, UserRound, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppServiceWorker } from "@/components/student-pwa";
import { BRAND } from "@/lib/brand";

const tabs = [
  { href: "/parent", label: "Home", icon: House },
  { href: "/parent/leave", label: "Leave", icon: CalendarCheck },
  { href: "/parent/meals", label: "Meals", icon: UtensilsCrossed },
  { href: "/parent/alerts", label: "Alerts", icon: Bell },
  { href: "/parent/profile", label: "Profile", icon: UserRound },
];

// "Ask the office" lives under Profile
const isActive = (pathname: string, href: string) =>
  href === "/parent" ? pathname === href : pathname.startsWith(href) || (href === "/parent/profile" && pathname.startsWith("/parent/questions"));

/** Keeps the chosen child (?child=) when moving between screens that show one child. */
function useChildQuery() {
  const child = useSearchParams().get("child");
  return (href: string) => (child && href !== "/parent/alerts" && href !== "/parent/profile" ? `${href}?child=${child}` : href);
}

/** Top bar: app mark, alerts bell and the parent's avatar. Turns frosted once the page scrolls. */
export function ParentTopBar({ initials, unread, photo }: { initials: string; unread: number; photo?: string | null }) {
  const pathname = usePathname();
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
        "sticky top-0 z-20 pt-[env(safe-area-inset-top)] transition-[background-color,box-shadow,backdrop-filter] duration-300",
        scrolled && "bg-canvas/80 shadow-[0_1px_0_rgb(11_29_51/0.08)] backdrop-blur-xl"
      )}
    >
      <div className="flex h-14 items-center gap-2.5 px-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BRAND.logo} alt={BRAND.short} className="size-9 shrink-0 rounded-[11px] shadow-sm" />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="line-clamp-2 font-display text-[13.5px] font-semibold leading-[1.15] text-ink-900">{BRAND.name}</p>
          <p className="truncate text-[10.5px] font-medium text-muted">Hostel · Parent app</p>
        </div>
        <Link
          href="/parent/alerts"
          aria-label={`Alerts${unread ? ` (${unread} new)` : ""}`}
          className="relative grid size-10 place-items-center rounded-full bg-white text-ink-700 shadow-sm ring-1 ring-line transition active:scale-90"
        >
          <Bell className="size-[18px]" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-canvas">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Link>
        <Link
          href="/parent/profile"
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

/** Floating dark tab bar at the bottom of the parent app. */
export function ParentTabBar({ unread }: { unread: number }) {
  const pathname = usePathname();
  const withChild = useChildQuery();
  // Offline support and installability for the parent app
  useAppServiceWorker();

  return (
    <nav className="fixed bottom-0 left-1/2 z-30 w-full max-w-[440px] -translate-x-1/2 px-3 pb-[calc(env(safe-area-inset-bottom)+10px)] print:hidden" aria-label="Parent app">
      <ul className="grid grid-cols-5 items-center rounded-[28px] bg-ink-950/92 px-1.5 py-1.5 shadow-[0_18px_40px_-12px_rgb(6_18_31/0.65)] ring-1 ring-white/10 backdrop-blur-xl">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={withChild(href)}
                aria-current={active ? "page" : undefined}
                className={cn("flex flex-col items-center gap-1 rounded-[20px] py-2 transition active:scale-90", active ? "text-white" : "text-white/45")}
              >
                <span className={cn("relative grid h-7 w-12 place-items-center rounded-full transition-colors", active && "bg-white/12")}>
                  <Icon className="size-[20px]" strokeWidth={active ? 2.4 : 2} />
                  {label === "Alerts" && unread > 0 && (
                    <span className="absolute -top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9.5px] font-bold text-white ring-2 ring-ink-950">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  )}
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
