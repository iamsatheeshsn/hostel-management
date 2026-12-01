import type { Metadata, Viewport } from "next";
import { captchaSiteKey } from "@/lib/captcha";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { HOME, ROLES, type Role } from "@/lib/session";
import { PORTALS } from "@/lib/portals";
import { getSettings } from "@/lib/settings";
import { LoginScreen } from "@/components/login-screen";

const asRole = (v: string) => (ROLES.includes(v as Role) ? (v as Role) : null);

export async function generateMetadata({ params }: { params: Promise<{ portal: string }> }): Promise<Metadata> {
  const role = asRole((await params).portal);
  const title = role ? `${PORTALS[role].title} sign in` : "Sign in";
  // The student sign-in page is part of the installable student app
  if (role === "student")
    return {
      title,
      manifest: "/student.webmanifest",
      appleWebApp: { capable: true, title: "C.A.T", statusBarStyle: "black-translucent" },
      icons: { apple: "/brand/icon-180.png" },
    };
  // So is the parent sign-in page, for the installable parent app
  if (role === "parent")
    return {
      title,
      manifest: "/parent.webmanifest",
      appleWebApp: { capable: true, title: "C.A.T Parent", statusBarStyle: "black-translucent" },
      icons: { apple: "/brand/icon-180.png" },
    };
  return { title };
}

export async function generateViewport({ params }: { params: Promise<{ portal: string }> }): Promise<Viewport> {
  const role = asRole((await params).portal);
  if (role === "student") return { themeColor: "#0f0718", width: "device-width", initialScale: 1, viewportFit: "cover" };
  if (role === "parent") return { themeColor: "#06121f", width: "device-width", initialScale: 1, viewportFit: "cover" };
  return { themeColor: "#0d1b18" };
}

export default async function PortalLogin({
  params,
  searchParams,
}: {
  params: Promise<{ portal: string }>;
  searchParams: Promise<{ next?: string }>;
}) {
  const role = asRole((await params).portal);
  if (!role) notFound();
  const session = await getSession();
  if (session) redirect(HOME[session.role]);
  const [{ next }, settings] = await Promise.all([searchParams, getSettings()]);
  // The "I'm not a robot" check is on every portal's sign-in except the student app
  return <LoginScreen role={role} college={settings.college_name || "College Hostel"} next={next} captchaKey={role === "student" || role === "parent" ? null : captchaSiteKey()} />;
}
