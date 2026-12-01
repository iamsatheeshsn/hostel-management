import type { Metadata, Viewport } from "next";
import { unreadCount } from "@/lib/notify";
import { requireRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { initials } from "@/lib/utils";
import { userPhotoV } from "@/lib/user-photo";
import { scheduleJobs } from "@/lib/after-request";
import { userPhotoUrl } from "@/components/student-photo";
import { StudentBackdrop, StudentTabBar, StudentTopBar } from "./student-nav";

export const metadata: Metadata = {
  title: { default: "C.A.T Hostel", template: "%s · C.A.T Hostel" },
  manifest: "/student.webmanifest",
  appleWebApp: { capable: true, title: "C.A.T", statusBarStyle: "default" },
  icons: { apple: "/brand/icon-180.png" },
};

export const viewport: Viewport = { themeColor: "#f7f4fc", width: "device-width", initialScale: 1, viewportFit: "cover" };

/**
 * The student app shell. On a phone it fills the screen; on a computer it sits in a phone-width
 * column on a dark backdrop, so it always looks and feels like the installed app.
 */
export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("student");
  scheduleJobs();
  const [settings, unread, photoV] = await Promise.all([getSettings(), unreadCount(session.uid), userPhotoV(session.uid)]);
  return (
    <div data-portal="student" data-density="compact" className="min-h-screen-compact bg-ink-950">
      {/* Backdrop around the app column on wide screens */}
      <div className="pointer-events-none fixed inset-0 hidden sm:block" aria-hidden>
        <div className="grain absolute inset-0" />
        <div className="dots absolute inset-0 opacity-40" />
      </div>

      <div className="student-app relative mx-auto min-h-screen-compact max-w-[440px] overflow-x-clip bg-canvas sm:shadow-[0_0_80px_-10px_rgb(0_0_0/0.6)] sm:ring-1 sm:ring-white/10">
        {/* Aurora glow behind the top of every screen */}
        <div className="aurora pointer-events-none absolute inset-x-0 top-0 h-[340px]" aria-hidden />
        <StudentBackdrop />
        <StudentTopBar college={settings.college_name || "College Hostel"} initials={initials(session.name)} unread={unread} photo={photoV ? userPhotoUrl(session.uid, photoV) : null} />
        <main className="relative z-[1] px-4 pb-36 pt-1">{children}</main>
        <StudentTabBar />
      </div>
    </div>
  );
}
