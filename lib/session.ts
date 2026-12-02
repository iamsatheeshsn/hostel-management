// Edge-safe session helpers (used by middleware and server code).
import { SignJWT, jwtVerify } from "jose";

export type Role = "admin" | "warden" | "canteen" | "staff" | "asset" | "student" | "parent";
export type Session = {
  uid: number;
  role: Role;
  name: string;
  /** When the token runs out (seconds) */
  exp?: number;
  /** Signed in with a temporary password: must choose their own before using the portal */
  mustChange?: boolean;
};

/** The screen where someone signed in with a temporary password chooses their own. */
export const FIRST_PASSWORD_PATH = "/welcome/password";

export const SESSION_COOKIE = "hms_session";
/**
 * People stay signed in until they press Sign out. A session lasts 400 days (the longest a browser
 * keeps a cookie) and is renewed at most once a day while the app is being used, so it never runs out.
 */
export const SESSION_DAYS = 400;
export const RENEW_AFTER_SECONDS = 24 * 3600;

/** True when the session should get a fresh token (it is a day old, or an older short-lived one). */
export const needsRenewal = (s: Session) => !s.exp || s.exp - Date.now() / 1000 < SESSION_DAYS * 24 * 3600 - RENEW_AFTER_SECONDS;

/** Cookie settings for the session (sign-in and renewal use the same). */
export const sessionCookie = (token: string) =>
  ({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 3600,
  }) as const;

function key() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return new TextEncoder().encode(secret);
}

export async function signSession(s: Session): Promise<string> {
  return new SignJWT({ role: s.role, name: s.name, ...(s.mustChange ? { mc: true } : {}) })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(s.uid))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return { uid: Number(payload.sub), role: payload.role as Role, name: String(payload.name ?? ""), exp: payload.exp, mustChange: payload.mc === true };
  } catch {
    return null;
  }
}

export const HOME: Record<Role, string> = {
  admin: "/admin",
  warden: "/warden",
  canteen: "/canteen",
  staff: "/staff",
  asset: "/asset",
  student: "/student",
  parent: "/parent",
};

export const ROLES: Role[] = ["admin", "warden", "canteen", "staff", "asset", "student", "parent"];

/** Each portal has its own sign-in page. */
export const loginPath = (role: Role) => `/login/${role}`;
