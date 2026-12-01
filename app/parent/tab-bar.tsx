"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Bell, CalendarCheck, Home, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/parent", label: "Home", icon: Home },
  { href: "/parent/leave", label: "Leave", icon: CalendarCheck },
  { href: "/parent/meals", label: "Meals", icon: UtensilsCrossed },
  { href: "/parent/alerts", label: "Alerts", icon: Bell },
];

/**
 * App-style tab bar for the parent app on phones (the sidebar menu is still there on wide screens).
 * Keeps the chosen child when moving between tabs, and leaves room for the phone's home indicator.
 */
export function ParentTabBar({ unread }: { unread: number }) {
  const path = usePathname();
  const child = useSearchParams().get("child");
  return (
    <>
      {/* Space so the last card isn't hidden behind the bar */}
      <div className="h-20 lg:hidden" aria-hidden />
      <nav
        aria-label="Parent app"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line/80 bg-white/90 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_-12px_rgb(11_29_51/0.25)] backdrop-blur-xl lg:hidden print:hidden"
      >
        <ul className="mx-auto grid max-w-md grid-cols-4">
          {TABS.map((t) => {
            const active = t.href === "/parent" ? path === "/parent" : path.startsWith(t.href);
            const href = child && t.href !== "/parent/alerts" ? `${t.href}?child=${child}` : t.href;
            return (
              <li key={t.href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn("relative flex flex-col items-center gap-0.5 pb-2 pt-2.5 text-[11px] font-semibold transition active:scale-95", active ? "text-brand-700" : "text-muted")}
                >
                  <span className={cn("relative grid h-8 w-14 place-items-center rounded-full transition", active && "bg-brand-100")}>
                    <t.icon className="size-[20px]" />
                    {t.label === "Alerts" && unread > 0 && (
                      <span className="absolute -top-1 right-1.5 grid min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-white">
                        {unread > 9 ? "9+" : unread}
                      </span>
                    )}
                  </span>
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
