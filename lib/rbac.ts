// Role-based access control: server-side checks. Every staff screen calls requirePage(), every change
// calls requireAction(), so hiding a button is never the only protection.
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "./auth";
import { query, queryOne } from "./db";
import type { Session } from "./session";
import { actsFor, allows, isModule, isPortal, ACTS, type Access, type Act, type ModuleKey, type Portal } from "./rbac-catalog";

export type RoleRow = {
  id: number;
  name: string;
  portal: Portal;
  system_key: Portal | null;
  color: string;
  description: string | null;
};

export type SignedIn = Access & { session: Session; portal: Portal; roleId: number };

/** Permissions of a role, limited to what applies in its portal. */
export async function rolePerms(role: Pick<RoleRow, "id" | "portal">): Promise<Access["perms"]> {
  const rows = await query<{ module: string; can_view: number; can_add: number; can_edit: number; can_delete: number }>(
    "SELECT module, can_view, can_add, can_edit, can_delete FROM role_permissions WHERE role_id = ?",
    [role.id]
  );
  const perms: Access["perms"] = {};
  for (const r of rows) {
    if (!isModule(r.module) || !r.can_view) continue; // nothing on a screen works without View
    const ticked: Record<Act, number> = { view: r.can_view, add: r.can_add, edit: r.can_edit, delete: r.can_delete };
    const acts = actsFor(r.module, role.portal).filter((a) => ticked[a]);
    if (acts.length) perms[r.module] = acts;
  }
  return perms;
}

/** The signed-in staff member with their role and permissions (null for students, parents and visitors). */
export const getAccess = cache(async (): Promise<SignedIn | null> => {
  const session = await getSession();
  if (!session || !isPortal(session.role)) return null;
  const portal = session.role;
  const role =
    (await queryOne<RoleRow>("SELECT r.id, r.name, r.portal, r.system_key, r.color, r.description FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ? AND r.portal = ?", [session.uid, portal])) ??
    (await queryOne<RoleRow>("SELECT id, name, portal, system_key, color, description FROM roles WHERE system_key = ?", [portal]));
  if (!role) return { session, portal, roleId: 0, full: false, roleName: "No role", perms: {} };
  const full = role.system_key === "admin";
  return { session, portal, roleId: role.id, full, roleName: role.name, perms: full ? {} : await rolePerms(role) };
});

/** The browser-safe part of getAccess(), for menus and buttons. */
export async function clientAccess(): Promise<Access | null> {
  const a = await getAccess();
  return a && { full: a.full, roleName: a.roleName, perms: a.perms };
}

export async function can(module: ModuleKey, act: Act = "view"): Promise<boolean> {
  return allows(await getAccess(), module, act);
}

/** Every permission on a screen at once, e.g. `const p = await perms("students"); p.add && …` */
export async function perms(module: ModuleKey): Promise<Record<Act, boolean>> {
  const a = await getAccess();
  return Object.fromEntries(ACTS.map((act) => [act, allows(a, module, act)])) as Record<Act, boolean>;
}

// Where someone lands when a screen is closed to them: their portal's home, or the first screen they may open
const LANDING: Record<Portal, [string, ModuleKey | null][]> = {
  admin: [["/admin", null]],
  canteen: [["/canteen", null]],
  warden: [["/warden", "headcount"], ["/warden/movement", "leave"], ["/warden/complaints", "complaints"], ["/warden/whatsapp", "whatsapp"]],
  staff: [["/staff", "leave"], ["/staff/students", "students"], ["/staff/rooms", "rooms"], ["/staff/whatsapp", "whatsapp"]],
  asset: [["/asset", "assets"]],
};
export function landingFor(a: SignedIn): string {
  return LANDING[a.portal].find(([, m]) => m === null || allows(a, m))?.[0] ?? "/account";
}

const withDenied = (path: string, code: string) => {
  const url = new URL(path, "http://x");
  url.searchParams.set("denied", code);
  return url.pathname + url.search;
};

/** For pages: the screen needs this permission (View by default), or the person is sent somewhere they may be. */
export async function requirePage(module: ModuleKey, act: Act = "view"): Promise<SignedIn> {
  const a = await getAccess();
  if (!a) redirect("/login");
  if (!allows(a, module, act)) redirect(withDenied(landingFor(a), `${module}.${act}`));
  return a;
}

/** For server actions: the change needs this permission, or the page reloads with a notice. */
export async function requireAction(module: ModuleKey, act: Act): Promise<Session> {
  const a = await getAccess();
  if (!a) redirect("/login");
  if (!allows(a, module, act)) {
    let back = landingFor(a);
    const h = await headers();
    try {
      const ref = new URL(h.get("referer") ?? "");
      if (ref.host === h.get("host")) {
        ref.searchParams.delete("denied");
        back = ref.pathname + ref.search;
      }
    } catch {}
    redirect(withDenied(back, `${module}.${act}`));
  }
  return a.session;
}

/** For server actions that belong to more than one screen: any one of the permissions is enough. */
export async function requireAnyAction(...options: [ModuleKey, Act][]): Promise<Session> {
  const a = await getAccess();
  if (!a) redirect("/login");
  const ok = options.find(([m, act]) => allows(a, m, act));
  return ok ? a.session : requireAction(...options[0]);
}

/** Only the built-in Administrator role may manage roles (so nobody can give themselves more access). */
export async function requireFullAdmin(): Promise<Session> {
  const a = await getAccess();
  if (!a) redirect("/login");
  if (!a.full) redirect(withDenied(landingFor(a), "users.edit"));
  return a.session;
}

/** For API routes: true when the signed-in person has the permission. */
export async function apiAllows(module: ModuleKey, act: Act = "view"): Promise<boolean> {
  return allows(await getAccess(), module, act);
}
