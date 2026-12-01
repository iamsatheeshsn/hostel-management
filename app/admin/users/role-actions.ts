"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { execute, isDuplicate, query, queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getAccess, requireAction, requireFullAdmin, type RoleRow } from "@/lib/rbac";
import { ACTS, actsFor, isPortal, modulesFor, ROLE_COLORS, type Act } from "@/lib/rbac-catalog";
import { str, type FormState } from "@/lib/utils";

const roleById = (id: number) => queryOne<RoleRow>("SELECT id, name, portal, system_key, color, description FROM roles WHERE id = ?", [id]);

/** People using a role: accounts given it, plus (for built-in roles) accounts of its portal without a custom role. */
const memberCount = async (r: RoleRow) =>
  (await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE role_id = ? OR (role_id IS NULL AND ? IS NOT NULL AND role = ?)", [r.id, r.system_key, r.system_key]))?.n ?? 0;

// ---------- Roles (only the Administrator role may manage them) ----------

export async function saveRoleAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireFullAdmin();
  const id = Number(str(form, "id")) || null;
  const name = str(form, "name").replace(/\s+/g, " ");
  const color = str(form, "color");
  const description = str(form, "description").slice(0, 255) || null;
  const portal = str(form, "portal");
  const copyFrom = Number(str(form, "copy_from")) || null;
  const values = { name, color, description: description ?? "", portal, copy_from: String(copyFrom ?? "") };

  const errors: Record<string, string> = {};
  if (name.length < 2 || name.length > 60) errors.name = "Enter a name of 2 to 60 characters.";
  if (!(ROLE_COLORS as readonly string[]).includes(color)) errors.color = "Choose a colour.";

  if (id) {
    const role = await roleById(id);
    if (!role) return { message: "This role no longer exists." };
    if (role.system_key && name !== role.name) errors.name = "Built-in roles keep their name.";
    // The portal decides which sign-in page and menus the role uses; it can change only while nobody has the role
    const newPortal = isPortal(portal) ? portal : role.portal;
    if (!role.system_key && newPortal !== role.portal && (await memberCount(role)) > 0) errors.portal = "Move its people to another role first, then change the portal.";
    if (Object.keys(errors).length) return { message: "Please fix the highlighted fields.", errors, values };
    try {
      await execute("UPDATE roles SET name = ?, color = ?, description = ?, portal = ?, updated_at = NOW() WHERE id = ?", [name, color, description, role.system_key ? role.portal : newPortal, id]);
    } catch (err) {
      if (isDuplicate(err, "uq_roles_name")) return { message: "Please fix the highlighted fields.", errors: { name: "Another role already has this name." }, values };
      throw err;
    }
    await audit(session.uid, "update", "role", id, { name, portal: newPortal });
    revalidatePath("/admin/users");
    return { ok: true, message: `${name} saved.` };
  }

  if (!isPortal(portal)) errors.portal = "Choose where this role signs in.";
  if (Object.keys(errors).length) return { message: "Please fix the highlighted fields.", errors, values };
  let newId: number;
  try {
    newId = await transaction(async (tx) => {
      const r = await execute("INSERT INTO roles (name, portal, color, description, created_by) VALUES (?, ?, ?, ?, ?)", [name, portal, color, description, session.uid], tx);
      const source = copyFrom ? await roleById(copyFrom) : null;
      if (source) {
        // Copy the permissions that also exist in the new role's portal (Administrator = everything there)
        const rows = source.system_key === "admin" ? null : await query<{ module: string; can_view: number; can_add: number; can_edit: number; can_delete: number }>("SELECT module, can_view, can_add, can_edit, can_delete FROM role_permissions WHERE role_id = ?", [source.id], tx);
        for (const m of modulesFor(portal as never)) {
          const acts = actsFor(m.key, portal as never);
          const row = rows?.find((x) => x.module === m.key);
          const has = (a: Act) => acts.includes(a) && (rows === null || !!row?.[`can_${a}`]);
          if (!has("view")) continue;
          await execute("INSERT INTO role_permissions (role_id, module, can_view, can_add, can_edit, can_delete) VALUES (?, ?, 1, ?, ?, ?)", [r.insertId, m.key, has("add") ? 1 : 0, has("edit") ? 1 : 0, has("delete") ? 1 : 0], tx);
        }
      }
      return r.insertId;
    });
  } catch (err) {
    if (isDuplicate(err, "uq_roles_name")) return { message: "Please fix the highlighted fields.", errors: { name: "Another role already has this name." }, values };
    throw err;
  }
  await audit(session.uid, "create", "role", newId, { name, portal, copy_from: copyFrom });
  revalidatePath("/admin/users");
  redirect(`/admin/users?tab=roles&role=${newId}`);
}

export async function deleteRoleAction(form: FormData) {
  const session = await requireFullAdmin();
  const role = await roleById(Number(form.get("id")));
  if (!role || role.system_key) return;
  if ((await memberCount(role)) > 0) redirect(`/admin/users?tab=roles&role=${role.id}&inuse=1`);
  await execute("DELETE FROM roles WHERE id = ?", [role.id]);
  await audit(session.uid, "delete", "role", role.id, { name: role.name });
  revalidatePath("/admin/users");
  redirect("/admin/users?tab=roles");
}

/** Saves the permission matrix: fields named p.<module>.<act> that are ticked. */
export async function savePermissionsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireFullAdmin();
  const role = await roleById(Number(str(form, "role_id")));
  if (!role) return { message: "This role no longer exists." };
  if (role.system_key === "admin") return { message: "The Administrator role always has full access." };

  const rows = modulesFor(role.portal)
    .map((m) => {
      const allowed = actsFor(m.key, role.portal);
      const on = Object.fromEntries(ACTS.map((a) => [a, allowed.includes(a) && form.get(`p.${m.key}.${a}`) === "on"])) as Record<Act, boolean>;
      if (on.add || on.edit || on.delete) on.view = true; // changing something means seeing it
      return { module: m.key, on };
    })
    .filter((r) => r.on.view);

  await transaction(async (tx) => {
    await execute("DELETE FROM role_permissions WHERE role_id = ?", [role.id], tx);
    for (const r of rows) {
      await execute("INSERT INTO role_permissions (role_id, module, can_view, can_add, can_edit, can_delete) VALUES (?, ?, 1, ?, ?, ?)", [role.id, r.module, r.on.add ? 1 : 0, r.on.edit ? 1 : 0, r.on.delete ? 1 : 0], tx);
    }
    await execute("UPDATE roles SET updated_at = NOW() WHERE id = ?", [role.id], tx);
  });
  await audit(session.uid, "set_permissions", "role", role.id, Object.fromEntries(rows.map((r) => [r.module, ACTS.filter((a) => r.on[a]).join(",")])));
  revalidatePath("/", "layout");
  return { ok: true, message: `Permissions for ${role.name} saved. They apply from the next page each person opens.` };
}

// ---------- Giving an account a role ----------

export async function changeRoleAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("users", "edit");
  const access = await getAccess();
  const id = Number(str(form, "id"));
  const role = await roleById(Number(str(form, "role_id")));
  if (!role) return { errors: { role_id: "Choose a role." } };
  if (id === session.uid) return { message: "You can't change your own role. Ask another administrator." };
  const user = await queryOne<{ name: string; role: string; role_id: number | null }>("SELECT name, role, role_id FROM users WHERE id = ? AND role IN ('admin','warden','canteen','staff','asset')", [id]);
  if (!user) return { message: "This account no longer exists." };
  // Only an administrator can make someone an administrator, or change an administrator's role
  const wasAdmin = user.role === "admin" && user.role_id === null;
  if ((role.system_key === "admin" || wasAdmin) && !access?.full) return { message: "Only an administrator can give or take away the Administrator role." };

  await execute("UPDATE users SET role = ?, role_id = ? WHERE id = ?", [role.portal, role.system_key ? null : role.id, id]);
  await audit(session.uid, "change_role", "user", id, { role: role.name, portal: role.portal });
  revalidatePath("/admin/users");
  const moved = role.portal !== user.role;
  return { ok: true, message: moved ? `${user.name} is now ${role.name}. They'll be asked to sign in again on the ${role.portal === "admin" ? "Admin Console" : "new portal's"} sign-in page.` : `${user.name} is now ${role.name}.` };
}
