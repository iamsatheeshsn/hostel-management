import type { Role } from "@/lib/session";
import { requireRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { logoutAction } from "@/app/login/actions";
import { ShellFrame } from "./shell-frame";
import { unreadCount } from "@/lib/notify";
import { userPhotoV } from "@/lib/user-photo";
import { scheduleJobs } from "@/lib/after-request";
import { clientAccess } from "@/lib/rbac";

const ALERTS: Partial<Record<Role, string>> = { admin: "/admin/notifications?tab=mine", warden: "/warden/alerts", staff: "/staff/alerts", parent: "/parent/alerts" };

export async function AppShell({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const session = await requireRole(...roles);
  scheduleJobs();
  const [settings, unread, photoV, access] = await Promise.all([getSettings(), unreadCount(session.uid), userPhotoV(session.uid), clientAccess()]);
  return (
    <ShellFrame role={session.role} userName={session.name} college={settings.college_name || "College Hostel"} logout={logoutAction} unread={unread} alertsHref={ALERTS[session.role]} userId={session.uid} photoV={photoV} access={access}>
      {children}
    </ShellFrame>
  );
}
