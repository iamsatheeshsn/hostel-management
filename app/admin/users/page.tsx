import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ChevronRight, KeyRound, Lock, ShieldCheck, Sparkles, Users } from "lucide-react";
import { query } from "@/lib/db";
import { requirePage, rolePerms, type RoleRow } from "@/lib/rbac";
import { allows, modulesFor, PORTAL_LABEL, ROLE_DOT, type Portal } from "@/lib/rbac-catalog";
import { cn, formatDate } from "@/lib/utils";
import { ConfirmButton } from "@/components/ui/confirm";
import { Card } from "@/components/ui/card";
import { PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { UserPhoto } from "@/components/student-photo";
import { UserPhotoButton } from "@/components/photo-forms";
import { USER_PHOTO_V } from "@/lib/user-photo";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { NewStaffButton, ResetPasswordButton } from "./user-forms";
import { toggleUserAction } from "./actions";
import { deleteRoleAction } from "./role-actions";
import { ChangeRoleButton, RoleDialogButton, RoleMatrix, type RoleInfo } from "./role-ui";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";

export const metadata: Metadata = { title: "Staff & users" };

const tone = (c: string) => (["ink", "violet", "sky", "green", "amber", "rose", "slate"].includes(c) ? (c as Tone) : "slate");

async function loadRoles(): Promise<RoleInfo[]> {
  return query<RoleInfo>(
    `SELECT r.id, r.name, r.portal, r.system_key, r.color, r.description,
            (SELECT COUNT(*) FROM users u WHERE u.status = 'active' AND (u.role_id = r.id OR (u.role_id IS NULL AND u.role = r.system_key))) AS members
       FROM roles r
      ORDER BY r.system_key IS NULL, FIELD(r.portal, 'admin', 'warden', 'canteen', 'staff', 'asset'), r.name`
  );
}

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ page?: string; tab?: string; role?: string; inuse?: string }> }) {
  const access = await requirePage("users");
  const session = access.session;
  const sp = await searchParams;
  const tab = sp.tab === "roles" ? "roles" : "accounts";
  const roles = await loadRoles();
  const canAdd = allows(access, "users", "add");

  return (
    <>
      <PageHeader
        title="Staff & users"
        description="Accounts for the people who run the hostel, and what each role is allowed to see and do. Student and parent logins are created with each student."
        actions={tab === "roles" ? access.full && <RoleDialogButton roles={roles} /> : canAdd && <NewStaffButton roles={roles} canGiveAdmin={access.full} />}
      />

      <div className="mb-6 inline-flex gap-1 rounded-2xl bg-white/80 p-1 shadow-sm ring-1 ring-line">
        <TabLink href="/admin/users" active={tab === "accounts"} icon={<Users className="size-4" />}>
          Accounts
        </TabLink>
        <TabLink href="/admin/users?tab=roles" active={tab === "roles"} icon={<ShieldCheck className="size-4" />}>
          Roles &amp; permissions <span className="num rounded-full bg-canvas px-1.5 text-[11px] text-muted">{roles.length}</span>
        </TabLink>
      </div>

      {tab === "roles" ? (
        <RolesTab roles={roles} selectedId={Number(sp.role) || null} canManage={access.full} inUse={sp.inuse === "1"} />
      ) : (
        <AccountsTab page={sp.page} roles={roles} me={session.uid} canEdit={allows(access, "users", "edit")} canToggle={allows(access, "users", "delete")} canGiveAdmin={access.full} />
      )}
    </>
  );
}

function TabLink({ href, active, icon, children }: { href: string; active: boolean; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition",
        active ? "bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-md shadow-brand-600/25" : "text-muted hover:bg-canvas hover:text-body"
      )}
    >
      {icon}
      {children}
    </Link>
  );
}

// ---------- Accounts ----------

async function AccountsTab({ page, roles, me, canEdit, canToggle, canGiveAdmin }: { page?: string; roles: RoleInfo[]; me: number; canEdit: boolean; canToggle: boolean; canGiveAdmin: boolean }) {
  const [paged, counts] = await Promise.all([
    paginate<{ photo_v: number | null; id: number; name: string; email: string | null; mobile: string | null; role: Portal; role_id: number | null; status: string; last_login_at: string | null; blocks: string | null }>(
      `SELECT u.id, u.name, u.email, u.mobile, u.role, u.role_id, u.status, u.last_login_at, ${USER_PHOTO_V("u")} AS photo_v,
              (SELECT GROUP_CONCAT(b.code ORDER BY b.code SEPARATOR ', ') FROM blocks b WHERE b.warden_user_id = u.id) AS blocks
         FROM users u WHERE u.role IN ('admin','warden','canteen','staff','asset')
        ORDER BY FIELD(u.role,'admin','warden','canteen','staff','asset'), u.name`,
      [],
      page
    ),
    query<{ role: string; n: number }>("SELECT role, COUNT(*) AS n FROM users WHERE status = 'active' AND role IN ('student','parent') GROUP BY role"),
  ]);
  const count = Object.fromEntries(counts.map((c) => [c.role, c.n]));
  const roleOf = (u: { role: Portal; role_id: number | null }) => roles.find((r) => (u.role_id ? r.id === u.role_id : r.system_key === u.role));
  const shown = roles.filter((r) => r.members > 0 || !r.system_key);

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
        {shown.map((r) => (
          <Link key={r.id} href={`/admin/users?tab=roles&role=${r.id}`} className="group">
            <Card className="h-full px-4 py-3.5 transition group-hover:-translate-y-0.5 group-hover:shadow-pop">
              <p className="flex items-center gap-1.5 truncate text-xs font-semibold text-muted">
                <span className={cn("size-2 shrink-0 rounded-full", ROLE_DOT[r.color] ?? ROLE_DOT.slate)} />
                {r.name}
              </p>
              <p className="num mt-1 text-2xl font-semibold text-ink-900">{r.members}</p>
            </Card>
          </Link>
        ))}
        {(["student", "parent"] as const).map((r) => (
          <Card key={r} className="px-4 py-3.5">
            <p className="text-xs font-semibold text-muted">{r === "student" ? "Students" : "Parents"}</p>
            <p className="num mt-1 text-2xl font-semibold text-ink-900">{count[r] ?? 0}</p>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Role</Th>
              <Th>Contact</Th>
              <Th>Last sign-in</Th>
              <Th>Status</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {paged.rows.map((u) => {
              const role = roleOf(u);
              const isAdmin = role?.system_key === "admin";
              return (
                <tr key={u.id} className="hover:bg-canvas/60">
                  <Td>
                    <div className="flex items-center gap-3">
                      <UserPhoto id={u.id} name={u.name} v={u.photo_v} />
                      <div>
                        <p className="whitespace-nowrap font-semibold text-body">
                          {u.name} {u.id === me && <span className="text-xs font-medium text-muted">(you)</span>}
                        </p>
                        {u.blocks && <p className="text-xs text-muted">Block {u.blocks}</p>}
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <Link href={role ? `/admin/users?tab=roles&role=${role.id}` : "#"} className="inline-flex flex-col gap-0.5">
                      <Badge tone={tone(role?.color ?? "slate")}>{role?.name ?? "No role"}</Badge>
                      {role && !role.system_key && <span className="pl-1 text-[11px] text-muted">{PORTAL_LABEL[role.portal]}</span>}
                    </Link>
                  </Td>
                  <Td>
                    <p className="text-body">{u.email}</p>
                    <p className="text-xs text-muted">{u.mobile ?? "—"}</p>
                  </Td>
                  <Td className="whitespace-nowrap text-muted">{u.last_login_at ? formatDate(u.last_login_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Never"}</Td>
                  <Td>
                    <Badge tone={u.status === "active" ? "green" : "slate"} dot>
                      {u.status === "active" ? "Active" : "Inactive"}
                    </Badge>
                  </Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      {canEdit && <UserPhotoButton userId={u.id} name={u.name} v={u.photo_v} />}
                      {canEdit && u.id !== me && (!isAdmin || canGiveAdmin) && <ChangeRoleButton user={{ id: u.id, name: u.name, role: u.role }} currentRoleId={role?.id ?? null} roles={roles} canGiveAdmin={canGiveAdmin} />}
                      {canEdit && (!isAdmin || canGiveAdmin) && <ResetPasswordButton id={u.id} name={u.name} />}
                      {canToggle && u.id !== me && (!isAdmin || canGiveAdmin) &&
                        (u.status === "active" ? (
                          <ConfirmButton
                            action={toggleUserAction}
                            fields={{ id: u.id }}
                            tone="warning"
                            title={`Deactivate ${u.name}?`}
                            message="They will not be able to sign in until you activate the account again. Nothing is deleted."
                            confirmLabel="Deactivate"
                            className={buttonClass("ghost", "sm", "text-rose-600 hover:bg-rose-50")}
                          >
                            Deactivate
                          </ConfirmButton>
                        ) : (
                          <form action={toggleUserAction}>
                            <input type="hidden" name="id" value={u.id} />
                            <Button variant="ghost" size="sm" className="text-brand-700">
                              Activate
                            </Button>
                          </form>
                        ))}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
        <Pagination {...paged} path="/admin/users" noun={["staff account", "staff accounts"]} />
      </Card>
    </>
  );
}

// ---------- Roles & permissions ----------

async function RolesTab({ roles, selectedId, canManage, inUse }: { roles: RoleInfo[]; selectedId: number | null; canManage: boolean; inUse: boolean }) {
  const role = roles.find((r) => r.id === selectedId) ?? roles[0];
  if (!role) return null;
  const perms = role.system_key === "admin" ? {} : await rolePerms(role as RoleRow);
  const members = await query<{ id: number; name: string; photo_v: number | null }>(
    `SELECT u.id, u.name, ${USER_PHOTO_V("u")} AS photo_v FROM users u
      WHERE u.status = 'active' AND (u.role_id = ? OR (u.role_id IS NULL AND ? IS NOT NULL AND u.role = ?)) ORDER BY u.name LIMIT 12`,
    [role.id, role.system_key, role.system_key]
  );
  const screens = role.system_key === "admin" ? modulesFor(role.portal).length : Object.keys(perms).length;
  const builtIn = roles.filter((r) => r.system_key);
  const custom = roles.filter((r) => !r.system_key);

  return (
    <div className="grid gap-6 xl:grid-cols-[300px_minmax(0,1fr)] 2xl:grid-cols-[320px_minmax(0,1fr)]">
      {/* Role list */}
      <aside className="space-y-5">
        <RoleList title="Built-in roles" roles={builtIn} selected={role.id} />
        <RoleList title="Custom roles" roles={custom} selected={role.id} empty={canManage ? "Create roles such as Accountant or Assistant warden with just the screens they need." : "No custom roles yet."} />
        <Card className="hidden overflow-hidden p-0 xl:block">
          <div className="bg-gradient-to-br from-brand-50 via-white to-saffron-50 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink-900">
              <Sparkles className="size-4 text-brand-600" /> How roles work
            </p>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-muted">
              <li>Each person has one role. Their menus, pages and buttons follow its ticks.</li>
              <li>A role signs in through one portal; that decides which screens it can be given.</li>
              <li>Changes apply from the next page a person opens. Every change is in the Activity log.</li>
            </ul>
          </div>
        </Card>
      </aside>

      {/* Selected role */}
      <div className="min-w-0 space-y-6">
        {inUse && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> This role still has people. Give them another role on the Accounts tab, then delete it.
          </div>
        )}
        <Card className="overflow-hidden p-0">
          <div className="relative overflow-hidden border-b border-line px-5 py-5 sm:px-6">
            <div className={cn("pointer-events-none absolute -right-16 -top-16 size-48 rounded-full opacity-[0.12] blur-2xl", ROLE_DOT[role.color] ?? ROLE_DOT.slate)} aria-hidden />
            <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 items-start gap-4">
                <span className={cn("grid size-14 shrink-0 place-items-center rounded-2xl text-white shadow-lg ring-4 ring-white", ROLE_DOT[role.color] ?? ROLE_DOT.slate)}>
                  {role.system_key === "admin" ? <Lock className="size-6" /> : <KeyRound className="size-6" />}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-2xl font-semibold text-ink-900">{role.name}</h2>
                    <Badge tone={role.system_key ? "slate" : "violet"}>{role.system_key ? "Built-in" : "Custom"}</Badge>
                  </div>
                  <p className="mt-1 max-w-2xl text-sm text-muted">{role.description || "No description yet."}</p>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    <Chip>Signs in to the {PORTAL_LABEL[role.portal]}</Chip>
                    <Chip>
                      <span className="num font-semibold text-body">{screens}</span> screen{screens === 1 ? "" : "s"}
                    </Chip>
                    <Chip>
                      <span className="num font-semibold text-body">{role.members}</span> {role.members === 1 ? "person" : "people"}
                    </Chip>
                  </div>
                </div>
              </div>
              {canManage && (
                <div className="flex shrink-0 gap-2">
                  <RoleDialogButton role={role} roles={roles} />
                  {!role.system_key && (
                    <ConfirmButton
                      action={deleteRoleAction}
                      fields={{ id: role.id }}
                      title={`Delete ${role.name}?`}
                      message={role.members ? "Give its people another role first." : "The role and its permissions are removed. Nobody has this role."}
                      confirmLabel="Delete role"
                      disabled={role.members > 0}
                      className={buttonClass("secondary", "sm", "text-rose-600 hover:border-rose-300 hover:text-rose-700")}
                    >
                      Delete
                    </ConfirmButton>
                  )}
                </div>
              )}
            </div>
            {members.length > 0 && (
              <div className="relative mt-4 flex items-center gap-3">
                <div className="flex -space-x-2">
                  {members.slice(0, 8).map((m) => (
                    <span key={m.id} title={m.name} className="rounded-full ring-2 ring-white">
                      <UserPhoto id={m.id} name={m.name} v={m.photo_v} size="sm" />
                    </span>
                  ))}
                </div>
                <p className="truncate text-xs text-muted">
                  {members
                    .slice(0, 3)
                    .map((m) => m.name)
                    .join(", ")}
                  {role.members > 3 && ` and ${role.members - 3} more`}
                </p>
              </div>
            )}
          </div>
          <RoleMatrix key={role.id} role={role} initial={perms} editable={canManage} />
        </Card>
      </div>
    </div>
  );
}

function RoleList({ title, roles, selected, empty }: { title: string; roles: RoleInfo[]; selected: number; empty?: string }) {
  return (
    <div>
      <p className="mb-2 px-1 text-[10.5px] font-bold uppercase tracking-[0.16em] text-muted">{title}</p>
      {roles.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line-strong bg-white/60 px-4 py-4 text-xs leading-relaxed text-muted">{empty}</p>
      ) : (
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-1">
          {roles.map((r) => {
            const active = r.id === selected;
            return (
              <Link
                key={r.id}
                href={`/admin/users?tab=roles&role=${r.id}`}
                className={cn(
                  "group flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition",
                  active ? "border-brand-300 bg-white shadow-card ring-2 ring-brand-500/15" : "border-transparent hover:border-line hover:bg-white/80"
                )}
              >
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl text-white shadow-sm", ROLE_DOT[r.color] ?? ROLE_DOT.slate)}>
                  {r.system_key === "admin" ? <Lock className="size-4" /> : <span className="text-xs font-bold">{r.name.slice(0, 1).toUpperCase()}</span>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-sm font-semibold", active ? "text-ink-900" : "text-body")}>{r.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {PORTAL_LABEL[r.portal]} · {r.members} {r.members === 1 ? "person" : "people"}
                  </span>
                </span>
                <ChevronRight className={cn("size-4 shrink-0 transition", active ? "text-brand-600" : "text-ink-300 group-hover:translate-x-0.5")} />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1 rounded-full bg-canvas px-2.5 py-1 font-medium text-muted ring-1 ring-line">{children}</span>;
}

