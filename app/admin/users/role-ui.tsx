"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  BedDouble,
  Bell,
  Boxes,
  Building2,
  Check,
  DatabaseBackup,
  DoorOpen,
  History,
  ListChecks,
  Lock,
  MessageCircle,
  MoonStar,
  Package,
  Pencil,
  Plus,
  QrCode,
  Scale,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
  UtensilsCrossed,
  Wrench,
} from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import { ACT_LABEL, ACTS, actsFor, modulesFor, PORTAL_LABEL, PORTALS, ROLE_COLORS, ROLE_DOT, type Act, type ModuleKey, type Portal } from "@/lib/rbac-catalog";
import { changeRoleAction, saveRoleAction, savePermissionsAction } from "./role-actions";

export type RoleInfo = { id: number; name: string; portal: Portal; system_key: Portal | null; color: string; description: string | null; members: number };

export const MODULE_ICON: Record<ModuleKey, React.ComponentType<{ className?: string }>> = {
  students: Users,
  rooms: BedDouble,
  leave: DoorOpen,
  complaints: Wrench,
  headcount: MoonStar,
  whatsapp: MessageCircle,
  meals: UtensilsCrossed,
  scanner: QrCode,
  inventory: Package,
  waste: Scale,
  hostel: Building2,
  assets: Boxes,
  users: ShieldCheck,
  notifications: Bell,
  reports: BarChart3,
  masters: ListChecks,
  audit: History,
  backups: DatabaseBackup,
  settings: Settings,
};

const COLOR_NAME: Record<string, string> = { ink: "Charcoal", violet: "Violet", sky: "Sky", green: "Green", amber: "Amber", rose: "Rose", slate: "Grey" };

const PORTAL_HINT: Record<Portal, string> = {
  admin: "Office screens: students, rooms, reports, settings…",
  warden: "Night round, gate movement, complaints",
  canteen: "Meal scanner, stock, food waste, menu",
  staff: "Gate check-out / check-in, students, rooms",
  asset: "Asset register, locations, labels",
};

// ---------- Permission matrix ----------

type Grid = Partial<Record<ModuleKey, Act[]>>;
const sameGrid = (a: Grid, b: Grid) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<ModuleKey>;
  for (const k of keys) if ((a[k] ?? []).slice().sort().join() !== (b[k] ?? []).slice().sort().join()) return false;
  return true;
};

/**
 * The View / Add / Edit / Delete grid for one role. Ticking Add, Edit or Delete also ticks View (nobody
 * can change what they can't see); unticking View clears the rest of the row.
 */
export function RoleMatrix({ role, initial, editable }: { role: RoleInfo; initial: Grid; editable: boolean }) {
  const locked = role.system_key === "admin";
  const modules = useMemo(() => modulesFor(role.portal), [role.portal]);
  const full = useMemo(() => Object.fromEntries(modules.map((m) => [m.key, actsFor(m.key, role.portal)])) as Grid, [modules, role.portal]);
  const [grid, setGrid] = useState<Grid>(locked ? full : initial);
  const [saved, setSaved] = useState<Grid>(locked ? full : initial);
  const [state, action] = useActionState(savePermissionsAction, null);
  const canEdit = editable && !locked;

  // After a successful save the current ticks are the saved ones
  useEffect(() => {
    if (state?.ok) setSaved(grid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const dirty = !sameGrid(grid, saved);
  const has = (m: ModuleKey, a: Act) => !!grid[m]?.includes(a);

  function set(m: ModuleKey, a: Act, on: boolean) {
    setGrid((g) => {
      const avail = full[m] ?? [];
      let acts = new Set(g[m] ?? []);
      if (on) {
        acts.add(a);
        if (a !== "view") acts.add("view");
      } else {
        acts.delete(a);
        if (a === "view") acts = new Set();
      }
      return { ...g, [m]: avail.filter((x) => acts.has(x)) };
    });
  }
  const setRow = (m: ModuleKey, on: boolean) => setGrid((g) => ({ ...g, [m]: on ? [...(full[m] ?? [])] : [] }));
  const setColumn = (a: Act, on: boolean) => modules.forEach((m) => full[m.key]?.includes(a) && set(m.key, a, on));
  const preset = (kind: "view" | "all" | "none") =>
    setGrid(Object.fromEntries(modules.map((m) => [m.key, kind === "all" ? [...(full[m.key] ?? [])] : kind === "view" ? ["view"] : []])) as Grid);

  const screens = modules.filter((m) => has(m.key, "view")).length;
  const total = modules.reduce((n, m) => n + (grid[m.key]?.length ?? 0), 0);
  const columnState = (a: Act) => {
    const rows = modules.filter((m) => full[m.key]?.includes(a));
    const on = rows.filter((m) => has(m.key, a)).length;
    return { any: rows.length > 0, all: rows.length > 0 && on === rows.length };
  };

  const groups = [...new Set(modules.map((m) => m.group))];

  return (
    <form action={action} className="relative">
      <input type="hidden" name="role_id" value={role.id} />
      {modules.flatMap((m) => (grid[m.key] ?? []).map((a) => <input key={`${m.key}.${a}`} type="hidden" name={`p.${m.key}.${a}`} value="on" />))}

      <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-display text-lg font-semibold text-ink-900">Permissions</h3>
          <p className="mt-0.5 text-sm text-muted">
            <span className="num font-semibold text-body">{screens}</span> of {modules.length} screens ·{" "}
            <span className="num font-semibold text-body">{total}</span> permissions · signs in to the {PORTAL_LABEL[role.portal]}
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-1.5">
            <QuickButton onClick={() => preset("view")}>View only</QuickButton>
            <QuickButton onClick={() => preset("all")}>Everything</QuickButton>
            <QuickButton onClick={() => preset("none")}>Clear</QuickButton>
          </div>
        )}
      </div>

      {locked && (
        <div className="mx-5 mt-4 flex items-start gap-3 rounded-2xl bg-gradient-to-r from-ink-900 to-ink-800 p-4 text-white">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10">
            <Lock className="size-4" />
          </span>
          <div className="text-sm">
            <p className="font-semibold">Administrators always have full access</p>
            <p className="mt-0.5 text-white/70">Including roles and permissions, so the hostel can never be locked out. Create a custom role in the Admin Console for limited office access.</p>
          </div>
        </div>
      )}
      {!editable && !locked && (
        <p className="mx-5 mt-4 flex items-center gap-2 rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-muted">
          <Lock className="size-4 shrink-0" /> Only an administrator can change permissions. This is a read-only view.
        </p>
      )}

      <div className="overflow-x-auto px-2 pb-2 pt-3 sm:px-3">
        <table className="w-full min-w-[620px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th className="px-3 pb-2 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Screen</th>
              {ACTS.map((a) => {
                const c = columnState(a);
                return (
                  <th key={a} className="w-[84px] px-1 pb-2 text-center">
                    {canEdit && c.any ? (
                      <button
                        type="button"
                        onClick={() => setColumn(a, !c.all)}
                        className="rounded-lg px-2 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-muted transition hover:bg-brand-50 hover:text-brand-700"
                        title={c.all ? `Untick ${ACT_LABEL[a]} on every screen` : `Tick ${ACT_LABEL[a]} on every screen`}
                      >
                        {ACT_LABEL[a]}
                      </button>
                    ) : (
                      <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{ACT_LABEL[a]}</span>
                    )}
                  </th>
                );
              })}
              <th className="w-[76px] px-1 pb-2 text-center text-[11px] font-bold uppercase tracking-[0.12em] text-muted">All</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <GroupRows key={group} title={group}>
                {modules
                  .filter((m) => m.group === group)
                  .map((m) => {
                    const Icon = MODULE_ICON[m.key];
                    const avail = full[m.key] ?? [];
                    const rowAll = avail.every((a) => has(m.key, a));
                    const on = has(m.key, "view");
                    return (
                      <tr key={m.key} className="group/row">
                        <td className="rounded-l-2xl border-y border-l border-transparent px-3 py-2.5 transition group-hover/row:border-line group-hover/row:bg-canvas/60">
                          <div className="flex items-center gap-3">
                            <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl transition", on ? "bg-brand-50 text-brand-700 ring-1 ring-brand-100" : "bg-canvas text-ink-400")}>
                              <Icon className="size-[17px]" />
                            </span>
                            <div className="min-w-0">
                              <p className={cn("font-semibold", on ? "text-body" : "text-muted")}>{m.label}</p>
                              <p className="truncate text-xs text-muted">{m.acts.view}</p>
                            </div>
                          </div>
                        </td>
                        {ACTS.map((a) => (
                          <td key={a} className="border-y border-transparent px-1 py-2.5 text-center transition group-hover/row:border-line group-hover/row:bg-canvas/60">
                            {avail.includes(a) ? (
                              <Tick checked={has(m.key, a)} disabled={!canEdit} onChange={(v) => set(m.key, a, v)} label={`${ACT_LABEL[a]} · ${m.label}: ${m.acts[a]}`} />
                            ) : (
                              <span className="text-ink-300" title={`${m.label} has nothing to ${a}`}>
                                —
                              </span>
                            )}
                          </td>
                        ))}
                        <td className="rounded-r-2xl border-y border-r border-transparent px-1 py-2.5 text-center transition group-hover/row:border-line group-hover/row:bg-canvas/60">
                          <Switch checked={rowAll} disabled={!canEdit} onChange={(v) => setRow(m.key, v)} label={`Everything on ${m.label}`} />
                        </td>
                      </tr>
                    );
                  })}
              </GroupRows>
            ))}
          </tbody>
        </table>
      </div>

      {canEdit && (
        <div className="sticky bottom-0 z-10 rounded-b-3xl border-t border-line bg-white/90 px-5 py-3.5 backdrop-blur-md">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 text-sm">
              {dirty ? (
                <p className="flex items-center gap-2 font-medium text-amber-700">
                  <span className="size-2 animate-pulse rounded-full bg-amber-500" /> You have unsaved changes
                </p>
              ) : state?.ok ? (
                <p className="flex items-center gap-2 font-medium text-emerald-700">
                  <Check className="size-4" /> {state.message}
                </p>
              ) : (
                <p className="text-muted">Hover a tick to see exactly what it allows.</p>
              )}
              {state && !state.ok && <FormAlert state={state} className="mt-2" />}
            </div>
            <div className="flex shrink-0 justify-end gap-2">
              <Button type="button" variant="ghost" disabled={!dirty} onClick={() => setGrid(saved)}>
                Discard
              </Button>
              <SubmitButton pendingText="Saving…" disabled={!dirty}>
                Save permissions
              </SubmitButton>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}

function GroupRows({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <tr>
        <td colSpan={6} className="px-3 pb-1.5 pt-4">
          <p className="flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.16em] text-brand-700">
            {title}
            <span className="h-px flex-1 bg-gradient-to-r from-brand-100 to-transparent" />
          </p>
        </td>
      </tr>
      {children}
    </>
  );
}

function QuickButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-body shadow-sm transition hover:border-brand-300 hover:text-brand-700">
      {children}
    </button>
  );
}

function Tick({ checked, disabled, onChange, label }: { checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "inline-grid size-8 place-items-center rounded-[10px] transition duration-150",
        checked ? "bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-600/25" : "bg-white text-transparent ring-1 ring-inset ring-line-strong",
        !disabled && (checked ? "hover:from-brand-600 hover:to-brand-800 active:scale-95" : "hover:bg-brand-50 hover:text-brand-300 hover:ring-brand-300 active:scale-95"),
        disabled && "cursor-default",
        disabled && !checked && "bg-canvas ring-line"
      )}
    >
      <Check className="size-4" strokeWidth={3} />
    </button>
  );
}

function Switch({ checked, disabled, onChange, label }: { checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-6 w-10 shrink-0 rounded-full transition", checked ? "bg-brand-600" : "bg-line-strong", disabled && "cursor-default opacity-70")}
    >
      <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", checked ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}

// ---------- Creating and editing a role ----------

export function RoleDialogButton({ role, roles }: { role?: RoleInfo; roles: RoleInfo[] }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <>
      {role ? (
        <Button variant="secondary" size="sm" onClick={() => (setKey((k) => k + 1), setOpen(true))}>
          <Pencil className="size-3.5" /> Edit details
        </Button>
      ) : (
        <Button onClick={() => (setKey((k) => k + 1), setOpen(true))}>
          <Plus className="size-4" /> New role
        </Button>
      )}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={role ? `Edit ${role.name}` : "New role"}
        description={role ? "Name, colour and description of this role." : "A role is a set of permissions you can give to staff accounts."}
      >
        <RoleForm key={key} role={role} roles={roles} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function RoleForm({ role, roles, onDone }: { role?: RoleInfo; roles: RoleInfo[]; onDone: () => void }) {
  const [state, action] = useActionState(saveRoleAction, null);
  const v = state?.values ?? {};
  const [portal, setPortal] = useState<Portal>((v.portal as Portal) || role?.portal || "admin");
  const [color, setColor] = useState(v.color || role?.color || "violet");
  const e = state?.errors ?? {};
  const builtIn = !!role?.system_key;
  const portalLocked = builtIn || (!!role && role.members > 0);

  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);

  return (
    <form action={action} className="space-y-5">
      <FormAlert state={state} />
      {role && <input type="hidden" name="id" value={role.id} />}
      <Field label="Role name" htmlFor="r-name" required error={e.name} hint={builtIn ? "Built-in roles keep their name." : "For example Accountant, Assistant warden or Security supervisor."}>
        <Input id="r-name" name="name" defaultValue={v.name ?? role?.name} readOnly={builtIn} invalid={!!e.name} maxLength={60} />
      </Field>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-body">
          Signs in to <span className="text-rose-500">*</span>
        </legend>
        <input type="hidden" name="portal" value={portal} />
        <div className="grid gap-2 sm:grid-cols-2">
          {PORTALS.map((p) => (
            <button
              key={p}
              type="button"
              disabled={portalLocked && p !== portal}
              onClick={() => setPortal(p)}
              className={cn(
                "rounded-2xl border p-3 text-left transition",
                portal === p ? "border-brand-400 bg-brand-50/70 ring-2 ring-brand-500/20" : "border-line bg-white hover:border-brand-200",
                portalLocked && p !== portal && "cursor-not-allowed opacity-40"
              )}
            >
              <p className="flex items-center justify-between text-sm font-semibold text-body">
                {PORTAL_LABEL[p]} {portal === p && <Check className="size-4 text-brand-600" />}
              </p>
              <p className="mt-0.5 text-xs text-muted">{PORTAL_HINT[p]}</p>
            </button>
          ))}
        </div>
        <p className={cn("mt-1.5 text-xs", e.portal ? "font-medium text-rose-600" : "text-muted")}>
          {e.portal ?? (builtIn ? "Built-in roles stay with their portal." : portalLocked ? "Move its people to another role before changing this." : "Decides the sign-in page and which screens can be given.")}
        </p>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-body">Colour</legend>
        <input type="hidden" name="color" value={color} />
        <div className="flex flex-wrap gap-2">
          {ROLE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={COLOR_NAME[c]}
              title={COLOR_NAME[c]}
              className={cn("grid size-9 place-items-center rounded-xl transition", ROLE_DOT[c], color === c ? "ring-2 ring-brand-500 ring-offset-2" : "opacity-80 hover:opacity-100")}
            >
              {color === c && <Check className="size-4 text-white" strokeWidth={3} />}
            </button>
          ))}
        </div>
      </fieldset>

      <Field label="Description" htmlFor="r-desc" hint="Optional. What this role is for.">
        <Textarea id="r-desc" name="description" rows={2} maxLength={255} defaultValue={v.description ?? role?.description ?? ""} />
      </Field>

      {!role && (
        <Field label="Start from" htmlFor="r-copy" hint="Copy the permissions of an existing role (only the screens of the chosen portal are copied). You can change them next.">
          <Select id="r-copy" name="copy_from" defaultValue={v.copy_from ?? ""}>
            <option value="">No permissions (start empty)</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} · {PORTAL_LABEL[r.portal]}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pendingText="Saving…">{role ? "Save role" : "Create role"}</SubmitButton>
      </div>
    </form>
  );
}

// ---------- Giving an account a role ----------

export function ChangeRoleButton({ user, currentRoleId, roles, canGiveAdmin }: { user: { id: number; name: string; role: Portal }; currentRoleId: number | null; roles: RoleInfo[]; canGiveAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => (setKey((k) => k + 1), setOpen(true))}>
        <UserCog className="size-3.5" /> Role
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Change role" description={`What ${user.name} can see and do.`}>
        <ChangeRoleForm key={key} user={user} currentRoleId={currentRoleId} roles={roles} canGiveAdmin={canGiveAdmin} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function ChangeRoleForm({ user, currentRoleId, roles, canGiveAdmin, onDone }: { user: { id: number; name: string; role: Portal }; currentRoleId: number | null; roles: RoleInfo[]; canGiveAdmin: boolean; onDone: () => void }) {
  const [state, action] = useActionState(changeRoleAction, null);
  const [pick, setPick] = useState<number | null>(currentRoleId);
  const chosen = roles.find((r) => r.id === pick);
  const moving = chosen && chosen.portal !== user.role;

  if (state?.ok)
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-800 ring-1 ring-emerald-200">
          <Check className="mt-0.5 size-4 shrink-0" /> {state.message}
        </div>
        <Button className="w-full" onClick={onDone}>
          Done
        </Button>
      </div>
    );

  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />
      <input type="hidden" name="id" value={user.id} />
      <input type="hidden" name="role_id" value={pick ?? ""} />
      <div className="max-h-[52vh] space-y-4 overflow-y-auto pr-1">
        {PORTALS.map((p) => {
          const list = roles.filter((r) => r.portal === p);
          if (!list.length) return null;
          return (
            <div key={p}>
              <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">{PORTAL_LABEL[p]}</p>
              <div className="space-y-1.5">
                {list.map((r) => {
                  const blocked = r.system_key === "admin" && !canGiveAdmin;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      disabled={blocked}
                      onClick={() => setPick(r.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition",
                        pick === r.id ? "border-brand-400 bg-brand-50/70 ring-2 ring-brand-500/20" : "border-line hover:border-brand-200",
                        blocked && "cursor-not-allowed opacity-45"
                      )}
                    >
                      <span className={cn("size-2.5 shrink-0 rounded-full", ROLE_DOT[r.color] ?? ROLE_DOT.slate)} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-body">
                          {r.name} {r.id === currentRoleId && <span className="text-xs font-medium text-muted">(current)</span>}
                        </span>
                        {r.description && <span className="block truncate text-xs text-muted">{r.description}</span>}
                      </span>
                      {pick === r.id && <Check className="size-4 shrink-0 text-brand-600" />}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {moving && (
        <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800 ring-1 ring-amber-200">
          {user.name} will move to the <strong>{PORTAL_LABEL[chosen.portal]}</strong> and will be asked to sign in again there.
        </p>
      )}
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pendingText="Saving…" disabled={!pick || pick === currentRoleId}>
          Save role
        </SubmitButton>
      </div>
    </form>
  );
}
