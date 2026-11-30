// Edge-safe session helpers (used by middleware and server code).
import { SignJWT, jwtVerify } from "jose";

export type Role = "admin" | "warden" | "canteen" | "staff" | "asset" | "student" | "parent";
export type Session = { uid: number; role: Role; name: string };

export const SESSION_COOKIE = "hms_session";
export const SESSION_HOURS = 8;

function key() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return new TextEncoder().encode(secret);
}

export async function signSession(s: Session): Promise<string> {
  return new SignJWT({ role: s.role, name: s.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(s.uid))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return { uid: Number(payload.sub), role: payload.role as Role, name: String(payload.name ?? "") };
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
