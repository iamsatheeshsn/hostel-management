import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { requireRole } from "@/lib/auth";
import { unreadCount } from "@/lib/notify";
import { initials } from "@/lib/utils";
import { userPhotoV } from "@/lib/user-photo";
import { scheduleJobs } from "@/lib/after-request";
import { userPhotoUrl } from "@/components/student-photo";
import { ParentTabBar, ParentTopBar } from "./parent-nav";

// The Parent App is an installable app (PWA): its own manifest, home-screen icon and offline copy
export const metadata: Metadata = {
  title: { default: "C.A.T Parent", template: "%s · C.A.T Parent" },
  manifest: "/parent.webmanifest",
  appleWebApp: { capable: true, title: "C.A.T Parent", statusBarStyle: "default" },
  icons: { apple: "/brand/icon-180.png" },
};

export const viewport: Viewport = { themeColor: "#f4f8fc", width: "device-width", initialScale: 1, viewportFit: "cover" };

/**
 * The Parent App shell, built like the student app: full screen on a phone; on a computer it sits in
 * a phone-width column on a dark backdrop, so it always looks and feels like the installed app.
 */
export default async function ParentLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("parent");
  scheduleJobs();
  const [unread, photoV] = await Promise.all([unreadCount(session.uid), userPhotoV(session.uid)]);
  return (
    <div data-portal="parent" data-density="compact" className="min-h-screen-compact bg-ink-950">
      {/* Backdrop around the app column on wide screens */}
      <div className="pointer-events-none fixed inset-0 hidden sm:block" aria-hidden>
        <div className="grain absolute inset-0" />
        <div className="dots absolute inset-0 opacity-40" />
      </div>

      <div className="relative mx-auto min-h-screen-compact max-w-[440px] overflow-x-clip bg-canvas sm:shadow-[0_0_80px_-10px_rgb(0_0_0/0.6)] sm:ring-1 sm:ring-white/10">
        {/* Soft glow behind the top of every screen */}
        <div className="aurora pointer-events-none absolute inset-x-0 top-0 h-[340px]" aria-hidden />
        <Suspense>
          <ParentTopBar initials={initials(session.name)} unread={Number(unread)} photo={photoV ? userPhotoUrl(session.uid, photoV) : null} />
        </Suspense>
        <main className="relative z-[1] px-4 pb-36 pt-1">{children}</main>
        <Suspense>
          <ParentTabBar unread={Number(unread)} />
        </Suspense>
      </div>
    </div>
  );
}
