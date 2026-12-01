import type { Metadata } from "next";
import { Fragment } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight, Clock, GraduationCap, HeartHandshake, KeyRound, Lock, LogIn, Mail, Phone, Power, Search, ShieldCheck, Sparkles, Users } from "lucide-react";
import { query } from "@/lib/db";
import { requirePage, rolePerms, type RoleRow } from "@/lib/rbac";
import { ACT_LABEL, ACTS, actsFor, allows, MODULES, modulesFor, PORTAL_LABEL, ROLE_DOT, type Access, type Act, type ModuleDef, type Portal } from "@/lib/rbac-catalog";
import { cn, formatDate } from "@/lib/utils";
import { ConfirmButton } from "@/components/ui/confirm";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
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

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ page?: string; tab?: string; role?: string; inuse?: string; status?: string; q?: string }> }) {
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
        <AccountsTab sp={sp} roles={roles} me={session.uid} canEdit={allows(access, "users", "edit")} canToggle={allows(access, "users", "delete")} canGiveAdmin={access.full} />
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

type Account = { photo_v: number | null; id: number; name: string; email: string | null; mobile: string | null; role: Portal; role_id: number | null; status: string; last_login_at: string | null; blocks: string | null };

/** "5 min ago", "3 h ago", "2 days ago", "Never". */
function seen(d: string | null) {
  if (!d) return "Never";
  const min = Math.max(0, Math.round((Date.now() - new Date(d.replace(" ", "T")).getTime()) / 60000));
  if (min < 2) return "Just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  return days < 31 ? `${days} day${days === 1 ? "" : "s"} ago` : formatDate(d, { day: "numeric", month: "short", year: "numeric" });
}

async function AccountsTab({
  sp,
  roles,
  me,
  canEdit,
  canToggle,
  canGiveAdmin,
}: {
  sp: { page?: string; role?: string; status?: string; q?: string };
  roles: RoleInfo[];
  me: number;
  canEdit: boolean;
  canToggle: boolean;
  canGiveAdmin: boolean;
}) {
  const roleId = Number(sp.role) || null;
  const status = sp.status === "inactive" ? "inactive" : sp.status === "active" ? "active" : null;
  const q = (sp.q ?? "").trim();
  const filterRole = roleId ? roles.find((r) => r.id === roleId) : null;

  const where = ["u.role IN ('admin','warden','canteen','staff','asset')"];
  const params: (string | number)[] = [];
  if (filterRole) {
    where.push("(u.role_id = ? OR (u.role_id IS NULL AND u.role = ?))");
    params.push(filterRole.id, filterRole.system_key ?? "-");
  }
  if (status) {
    where.push("u.status = ?");
    params.push(status);
  }
  if (q) {
    where.push("(u.name LIKE ? OR u.email LIKE ? OR u.mobile LIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const [paged, counts, totals] = await Promise.all([
    paginate<Account>(
      `SELECT u.id, u.name, u.email, u.mobile, u.role, u.role_id, u.status, u.last_login_at, ${USER_PHOTO_V("u")} AS photo_v,
              (SELECT GROUP_CONCAT(b.code ORDER BY b.code SEPARATOR ', ') FROM blocks b WHERE b.warden_user_id = u.id) AS blocks
         FROM users u WHERE ${where.join(" AND ")}
        ORDER BY u.status = 'active' DESC, FIELD(u.role,'admin','warden','canteen','staff','asset'), u.name`,
      params,
      sp.page
    ),
    query<{ role: string; n: number }>("SELECT role, COUNT(*) AS n FROM users WHERE status = 'active' AND role IN ('student','parent') GROUP BY role"),
    query<{ total: number; active: number; inactive: number; week: number; never: number }>(
      `SELECT COUNT(*) AS total, SUM(status = 'active') AS active, SUM(status <> 'active') AS inactive,
              SUM(status = 'active' AND last_login_at >= NOW() - INTERVAL 7 DAY) AS week, SUM(status = 'active' AND last_login_at IS NULL) AS never
         FROM users WHERE role IN ('admin','warden','canteen','staff','asset')`
    ),
  ]);
  const count = Object.fromEntries(counts.map((c) => [c.role, Number(c.n)]));
  const t = totals[0];
  const active = Number(t?.active ?? 0);
  const inactive = Number(t?.inactive ?? 0);
  const never = Number(t?.never ?? 0);
  const roleOf = (u: { role: Portal; role_id: number | null }) => roles.find((r) => (u.role_id ? r.id === u.role_id : r.system_key === u.role));
  const withPeople = roles.filter((r) => r.members > 0);
  const link = (o: Record<string, string | number | null | undefined>) => {
    const p = new URLSearchParams();
    Object.entries({ role: roleId, status, q, ...o }).forEach(([k, v]) => v && p.set(k, String(v)));
    return `/admin/users${p.size ? `?${p}` : ""}`;
  };
  const chip = (on: boolean) =>
    cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition", on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-muted ring-line hover:text-body");

  return (
    <>
      {/* Summary */}
      <div className="mb-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <Card className="p-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[13px] font-semibold text-muted">Staff accounts</p>
              <p className="mt-0.5 font-display text-2xl font-semibold text-ink-900">
                <span className="num">{active}</span> active
                {inactive > 0 && <span className="text-base font-medium text-muted"> · {inactive} inactive</span>}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-100">
                <span className="num">{Number(t?.week ?? 0)}</span> signed in this week
              </span>
              {never > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-700 ring-1 ring-amber-100">
                  <span className="num">{never}</span> never signed in
                </span>
              )}
            </div>
          </div>
          <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-canvas">
            {withPeople.map((r) => (
              <span key={r.id} title={`${r.name}: ${r.members}`} className={ROLE_DOT[r.color] ?? ROLE_DOT.slate} style={{ width: `${(r.members / Math.max(1, active)) * 100}%` }} />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
            {roles.map((r) => (
              <Link key={r.id} href={`/admin/users?tab=roles&role=${r.id}`} className="group inline-flex items-center gap-1.5 text-xs">
                <span className={cn("size-2.5 rounded-full", ROLE_DOT[r.color] ?? ROLE_DOT.slate)} />
                <span className="font-semibold text-body group-hover:text-brand-700">{r.name}</span>
                <span className="num text-muted">{r.members}</span>
              </Link>
            ))}
          </div>
        </Card>
        <Card className="grid grid-cols-2 divide-x divide-line overflow-hidden p-0">
          {(["student", "parent"] as const).map((r) => (
            <Link key={r} href="/admin/students" className="group flex flex-col justify-center px-5 py-4 transition hover:bg-canvas/60">
              <span className={cn("grid size-9 place-items-center rounded-xl", r === "student" ? "bg-brand-50 text-brand-700" : "bg-saffron-50 text-saffron-700")}>
                {r === "student" ? <GraduationCap className="size-[18px]" /> : <HeartHandshake className="size-[18px]" />}
              </span>
              <p className="num mt-2 text-2xl font-semibold text-ink-900">{count[r] ?? 0}</p>
              <p className="text-xs text-muted">{r === "student" ? "Student logins" : "Parent logins"}</p>
            </Link>
          ))}
          <p className="col-span-2 border-t border-line bg-canvas/50 px-5 py-2.5 text-[11.5px] text-muted">Created with each student, on the student&apos;s page.</p>
        </Card>
      </div>

      <Card className="overflow-hidden">
        {/* Filters */}
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
            <Link href={link({ role: null, page: null })} className={chip(!roleId)}>
              All roles
            </Link>
            {withPeople.map((r) => (
              <Link key={r.id} href={link({ role: r.id, page: null })} className={chip(roleId === r.id)}>
                <span className={cn("size-2 rounded-full", ROLE_DOT[r.color] ?? ROLE_DOT.slate)} />
                {r.name}
              </Link>
            ))}
            <span className="mx-1 w-px shrink-0 bg-line" aria-hidden />
            {(["active", "inactive"] as const).map((s) => (
              <Link key={s} href={link({ status: status === s ? null : s, page: null })} className={chip(status === s)}>
                {s === "active" ? "Active" : "Inactive"}
              </Link>
            ))}
          </div>
          <form className="relative w-full shrink-0 lg:w-64" action="/admin/users">
            {roleId && <input type="hidden" name="role" value={roleId} />}
            {status && <input type="hidden" name="status" value={status} />}
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
            <input
              name="q"
              defaultValue={q}
              placeholder="Name, email or mobile…"
              className="h-10 w-full rounded-xl border border-line-strong bg-white pl-10 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
            />
          </form>
        </div>

        {paged.rows.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-semibold text-body">No accounts match</p>
            <Link href="/admin/users" className="mt-1 inline-block text-sm font-semibold text-brand-700">
              Clear filters
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {paged.rows.map((u) => {
              const role = roleOf(u);
              const isAdmin = role?.system_key === "admin";
              const off = u.status !== "active";
              const mine = u.id === me;
              const manage = !isAdmin || canGiveAdmin;
              return (
                <li
                  key={u.id}
                  className={cn("flex flex-wrap items-center gap-x-5 gap-y-2.5 px-4 py-3.5 transition hover:bg-canvas/50 sm:px-5", off && "bg-stone-50/60")}
                >
                  <div className={cn("flex min-w-[14rem] flex-1 items-center gap-3", off && "opacity-60")}>
                    <span className="relative shrink-0">
                      <UserPhoto id={u.id} name={u.name} v={u.photo_v} />
                      <span className={cn("absolute -bottom-0.5 -right-0.5 size-3 rounded-full ring-2 ring-white", off ? "bg-stone-400" : "bg-emerald-500")} title={off ? "Inactive" : "Active"} />
                    </span>
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 font-semibold text-body">
                        <span className="truncate">{u.name}</span>
                        {mine && <span className="shrink-0 rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand-700">You</span>}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        <Link href={role ? `/admin/users?tab=roles&role=${role.id}` : "#"}>
                          <Badge tone={tone(role?.color ?? "slate")}>{role?.name ?? "No role"}</Badge>
                        </Link>
                        {u.blocks && <span>Block {u.blocks}</span>}
                        {off && <span className="font-semibold text-stone-500">Inactive</span>}
                      </div>
                    </div>
                  </div>
                  <div className={cn("w-full min-w-0 pl-[3.25rem] text-sm sm:w-56 sm:shrink-0 sm:pl-0", off && "opacity-60")}>
                    <p className="flex items-center gap-1.5 text-body">
                      <Mail className="size-3.5 shrink-0 text-muted" />
                      <span className="truncate">{u.email ?? "—"}</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-xs text-muted">
                      <Phone className="size-3.5 shrink-0" />
                      {u.mobile ?? "—"}
                    </p>
                  </div>
                  <div className="w-full pl-[3.25rem] text-sm sm:w-36 sm:shrink-0 sm:pl-0">
                    <p className={cn("flex items-center gap-1.5", !u.last_login_at && !off ? "font-semibold text-amber-700" : "text-body")}>
                      <Clock className="size-3.5 shrink-0 text-muted" /> {seen(u.last_login_at)}
                    </p>
                    {u.last_login_at && <p className="pl-5 text-xs text-muted">{formatDate(u.last_login_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>}
                  </div>
                  <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
                    {canEdit && <UserPhotoButton userId={u.id} name={u.name} v={u.photo_v} />}
                    {canEdit && !mine && manage && <ChangeRoleButton user={{ id: u.id, name: u.name, role: u.role }} currentRoleId={role?.id ?? null} roles={roles} canGiveAdmin={canGiveAdmin} />}
                    {canEdit && manage && <ResetPasswordButton id={u.id} name={u.name} />}
                    {canToggle &&
                      !mine &&
                      manage &&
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
                          <Power className="size-4" /> Deactivate
                        </ConfirmButton>
                      ) : (
                        <form action={toggleUserAction}>
                          <input type="hidden" name="id" value={u.id} />
                          <Button variant="ghost" size="sm" className="text-emerald-700 hover:bg-emerald-50">
                            <Power className="size-4" /> Activate
                          </Button>
                        </form>
                      ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <Pagination {...paged} path="/admin/users" params={{ role: sp.role, status: status ?? undefined, q: q || undefined }} noun={["staff account", "staff accounts"]} />
      </Card>
    </>
  );
}

// ---------- Roles & permissions ----------

async function RolesTab({ roles, selectedId, canManage, inUse }: { roles: RoleInfo[]; selectedId: number | null; canManage: boolean; inUse: boolean }) {
  const role = roles.find((r) => r.id === selectedId) ?? roles[0];
  if (!role) return null;
  // Every role's permissions, for the selected role and the comparison
  const allPerms = new Map<number, Access["perms"]>(
    await Promise.all(
      roles.map(
        async (r) =>
          [r.id, r.system_key === "admin" ? Object.fromEntries(modulesFor(r.portal).map((m) => [m.key, actsFor(m.key, r.portal)])) : await rolePerms(r as RoleRow)] as const
      )
    )
  );
  const perms = role.system_key === "admin" ? {} : (allPerms.get(role.id) ?? {});
  const members = await query<{ id: number; name: string; photo_v: number | null }>(
    `SELECT u.id, u.name, ${USER_PHOTO_V("u")} AS photo_v FROM users u
      WHERE u.status = 'active' AND (u.role_id = ? OR (u.role_id IS NULL AND ? IS NOT NULL AND u.role = ?)) ORDER BY u.name LIMIT 12`,
    [role.id, role.system_key, role.system_key]
  );
  const mods = modulesFor(role.portal);
  const granted = allPerms.get(role.id) ?? {};
  const screens = mods.filter((m) => granted[m.key]?.length).length;
  const actStats = ACTS.map((a) => {
    const avail = mods.filter((m) => actsFor(m.key, role.portal).includes(a)).length;
    const on = mods.filter((m) => granted[m.key]?.includes(a)).length;
    return { act: a, avail, on };
  });
  const builtIn = roles.filter((r) => r.system_key);
  const custom = roles.filter((r) => !r.system_key);

  return (
    <div className="space-y-6">
      {/* Role picker on smaller screens: one scrolling strip */}
      <nav className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 xl:hidden" aria-label="Roles">
        {roles.map((r) => {
          const active = r.id === role.id;
          return (
            <Link
              key={r.id}
              href={`/admin/users?tab=roles&role=${r.id}`}
              className={cn(
                "flex shrink-0 items-center gap-2.5 rounded-2xl border py-2 pl-2 pr-3.5 transition",
                active ? "border-brand-300 bg-white shadow-card ring-2 ring-brand-500/15" : "border-line/80 bg-white/70 hover:bg-white"
              )}
            >
              <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl text-white", ROLE_DOT[r.color] ?? ROLE_DOT.slate)}>
                {r.system_key === "admin" ? <Lock className="size-3.5" /> : <span className="text-xs font-bold">{r.name.slice(0, 1).toUpperCase()}</span>}
              </span>
              <span className="leading-tight">
                <span className={cn("block whitespace-nowrap text-sm font-semibold", active ? "text-ink-900" : "text-body")}>{r.name}</span>
                <span className="block whitespace-nowrap text-[11px] text-muted">
                  {r.members} {r.members === 1 ? "person" : "people"}
                  {!r.system_key && " · custom"}
                </span>
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="grid gap-6 xl:grid-cols-[290px_minmax(0,1fr)] 2xl:grid-cols-[320px_minmax(0,1fr)]">
        {/* Role list (wide screens) */}
        <aside className="hidden space-y-5 xl:block">
          <RoleList title="Built-in roles" roles={builtIn} selected={role.id} />
          <RoleList title="Custom roles" roles={custom} selected={role.id} empty={canManage ? "Create roles such as Accountant or Assistant warden with just the screens they need." : "No custom roles yet."} />
          <Card className="overflow-hidden p-0">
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
                    <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1 text-xs font-medium text-muted ring-1 ring-line">
                      <LogIn className="size-3.5" /> Signs in to the <b className="font-semibold text-body">{PORTAL_LABEL[role.portal]}</b>
                    </p>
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

              {/* What this role can do, at a glance */}
              <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                <div className="rounded-2xl bg-ink-900 px-3.5 py-3 text-white">
                  <p className="text-[11px] font-semibold text-white/60">Screens</p>
                  <p className="num mt-0.5 text-xl font-semibold leading-none">
                    {screens}
                    <span className="text-sm font-medium text-white/50"> / {mods.length}</span>
                  </p>
                </div>
                {actStats.map((s) => (
                  <div key={s.act} className={cn("rounded-2xl px-3.5 py-3 ring-1", s.avail === 0 ? "bg-canvas/60 ring-line/70" : "bg-white ring-line")}>
                    <p className="text-[11px] font-semibold text-muted">{ACT_LABEL[s.act]}</p>
                    {s.avail === 0 ? (
                      <p className="mt-0.5 text-xs text-ink-300">Not on this portal</p>
                    ) : (
                      <>
                        <p className="num mt-0.5 text-xl font-semibold leading-none text-ink-900">
                          {s.on}
                          <span className="text-sm font-medium text-muted"> / {s.avail}</span>
                        </p>
                        <div className="mt-2 h-1 overflow-hidden rounded-full bg-canvas">
                          <div className={cn("h-full rounded-full", ACT_BAR[s.act])} style={{ width: `${(s.on / s.avail) * 100}%` }} />
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>

              <div className="relative mt-4 flex flex-wrap items-center justify-between gap-3">
                {members.length > 0 ? (
                  <div className="flex min-w-0 items-center gap-3">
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
                ) : (
                  <p className="text-xs text-muted">Nobody has this role yet. Give it to someone on the Accounts tab.</p>
                )}
                <Link href={`/admin/users?role=${role.id}`} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
                  See {role.members === 1 ? "account" : "accounts"} <ChevronRight className="size-3.5" />
                </Link>
              </div>
            </div>
            <RoleMatrix key={role.id} role={role} initial={perms} editable={canManage} />
          </Card>
        </div>
      </div>

      <CompareRoles roles={roles} perms={allPerms} selected={role.id} />
    </div>
  );
}

const ACT_BAR: Record<Act, string> = { view: "bg-sky-500", add: "bg-emerald-500", edit: "bg-amber-500", delete: "bg-rose-500" };

/** Every role side by side: for each screen, how much each role may do there. */
function CompareRoles({ roles, perms, selected }: { roles: RoleInfo[]; perms: Map<number, Access["perms"]>; selected: number }) {
  const groups = [...new Set(MODULES.map((m) => m.group))];
  const level = (r: RoleInfo, m: ModuleDef) => {
    const avail = m.portals[r.portal];
    if (!avail) return "na" as const;
    const got = perms.get(r.id)?.[m.key] ?? [];
    if (!got.length) return "none" as const;
    if (got.length === Object.keys(m.acts).length) return "full" as const;
    return got.length === 1 ? ("view" as const) : ("some" as const);
  };
  const CELL = {
    full: { cls: "bg-emerald-500 text-white", label: "Everything on the screen" },
    some: { cls: "bg-amber-400 text-white", label: "View and some changes" },
    view: { cls: "bg-sky-100 text-sky-700 ring-1 ring-sky-200", label: "View only" },
    none: { cls: "bg-canvas text-ink-300 ring-1 ring-line", label: "No access" },
    na: { cls: "", label: "Not on this role's portal" },
  };

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div>
          <h3 className="font-display text-xl font-semibold text-ink-900">All roles at a glance</h3>
          <p className="text-sm text-muted">What each role can do on every screen. Click a role to change it.</p>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[11.5px] text-muted">
          {(["full", "some", "view", "none"] as const).map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span className={cn("size-3 rounded-[4px]", CELL[k].cls)} /> {CELL[k].label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="text-ink-300">·</span> Not on its portal
          </span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-line bg-canvas/50">
              <th className="sticky left-0 z-[1] bg-[#fbfaf7] px-5 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-muted">Screen</th>
              {roles.map((r) => (
                <th key={r.id} className={cn("px-2 py-3 text-center", r.id === selected && "bg-brand-50/70")}>
                  <Link href={`/admin/users?tab=roles&role=${r.id}`} className="group inline-flex flex-col items-center gap-1">
                    <span className={cn("size-2.5 rounded-full", ROLE_DOT[r.color] ?? ROLE_DOT.slate)} />
                    <span className={cn("max-w-[7rem] truncate text-[12px] font-semibold group-hover:text-brand-700", r.id === selected ? "text-ink-900" : "text-body")}>{r.name}</span>
                    <span className="text-[10px] font-medium text-muted">{PORTAL_LABEL[r.portal]}</span>
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g}>
                <tr>
                  <td colSpan={roles.length + 1} className="bg-white px-5 pb-1.5 pt-4 text-[10.5px] font-bold uppercase tracking-[0.14em] text-brand-700">
                    {g}
                  </td>
                </tr>
                {MODULES.filter((m) => m.group === g).map((m) => (
                  <tr key={m.key} className="border-b border-line/60 last:border-0 hover:bg-canvas/40">
                    <td className="sticky left-0 z-[1] bg-white px-5 py-2 font-medium text-body">{m.label}</td>
                    {roles.map((r) => {
                      const l = level(r, m);
                      const got = perms.get(r.id)?.[m.key] ?? [];
                      return (
                        <td key={r.id} className={cn("px-2 py-2 text-center", r.id === selected && "bg-brand-50/40")}>
                          {l === "na" ? (
                            <span className="text-ink-300" title={CELL.na.label}>
                              ·
                            </span>
                          ) : (
                            <span
                              title={`${r.name} · ${m.label}: ${l === "none" ? "No access" : got.map((a) => ACT_LABEL[a]).join(", ")}`}
                              className={cn("mx-auto grid h-6 w-10 place-items-center rounded-lg text-[10px] font-bold", CELL[l].cls)}
                            >
                              {l === "none" ? "–" : got.map((a) => ACT_LABEL[a][0]).join("")}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line bg-canvas/40 px-5 py-2.5 text-[11.5px] text-muted">Letters show what is allowed: V view, A add, E edit, D delete.</p>
    </Card>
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

