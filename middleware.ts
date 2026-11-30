import { NextResponse, type NextRequest } from "next/server";
import { HOME, loginPath, needsRenewal, SESSION_COOKIE, sessionCookie, signSession, verifySession, type Role } from "@/lib/session";

const PREFIX: Record<string, Role> = {
  "/admin": "admin",
  "/warden": "warden",
  "/canteen": "canteen",
  "/staff": "staff",
  "/asset": "asset",
  "/student": "student",
  "/parent": "parent",
};

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  const prefix = Object.keys(PREFIX).find((p) => pathname === p || pathname.startsWith(p + "/"));
  if (!session) {
    // Send people to the sign-in page of the portal they were trying to open
    const url = new URL(prefix ? loginPath(PREFIX[prefix]) : "/login", req.url);
    if (prefix && pathname !== prefix) url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // Signed-in people stay signed in: renew the session (at most once a day) whenever the app is used
  const renewed = needsRenewal(session) ? await signSession(session) : null;
  const finish = (res: NextResponse) => {
    if (renewed) res.cookies.set(sessionCookie(renewed));
    return res;
  };

  // Admins may also open canteen screens (inventory, waste) and the Asset Desk
  const adminElsewhere = session.role === "admin" && (prefix === "/canteen" || prefix === "/asset");
  if (prefix && PREFIX[prefix] !== session.role && !adminElsewhere) {
    return finish(NextResponse.redirect(new URL(HOME[session.role], req.url)));
  }
  if (pathname === "/") return finish(NextResponse.redirect(new URL(HOME[session.role], req.url)));
  return finish(NextResponse.next());
}

export const config = {
  matcher: ["/", "/admin/:path*", "/warden/:path*", "/canteen/:path*", "/staff/:path*", "/asset/:path*", "/student/:path*", "/parent/:path*", "/account/:path*"],
};
