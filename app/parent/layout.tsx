import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/shell/app-shell";
import { AppServiceWorker } from "@/components/student-pwa";
import { getSession } from "@/lib/auth";
import { unreadCount } from "@/lib/notify";
import { ParentTabBar } from "./tab-bar";

// The parent portal is an installable app (PWA): its own manifest, home-screen icon and offline copy
export const metadata: Metadata = {
  manifest: "/parent.webmanifest",
  appleWebApp: { capable: true, title: "C.A.T Parent", statusBarStyle: "default" },
  icons: { apple: "/brand/icon-180.png" },
};

export const viewport: Viewport = { themeColor: "#f4f8fc", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  const unread = session?.role === "parent" ? await unreadCount(session.uid) : 0;
  return (
    <AppShell roles={["parent"]}>
      <AppServiceWorker />
      {children}
      <Suspense>
        <ParentTabBar unread={Number(unread)} />
      </Suspense>
    </AppShell>
  );
}
