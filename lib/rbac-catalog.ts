// Role-based access control: the screens ("modules") a role can be given, and what View / Add / Edit /
// Delete mean on each. Shared by the server checks (lib/rbac.ts), the menus and the permissions screen.

export const ACTS = ["view", "add", "edit", "delete"] as const;
export type Act = (typeof ACTS)[number];
export const ACT_LABEL: Record<Act, string> = { view: "View", add: "Add", edit: "Edit", delete: "Delete" };
const ACT_VERB: Record<Act, string> = { view: "open", add: "add to", edit: "change", delete: "delete from" };

/** The staff-side portals; every role signs in through one of them. */
export const PORTALS = ["admin", "warden", "canteen", "staff", "asset"] as const;
export type Portal = (typeof PORTALS)[number];
export const PORTAL_LABEL: Record<Portal, string> = {
  admin: "Admin Console",
  warden: "Warden Desk",
  canteen: "Canteen Kitchen",
  staff: "Hostel Staff",
  asset: "Asset Desk",
};
export const isPortal = (v: unknown): v is Portal => PORTALS.includes(v as Portal);

export type ModuleKey =
  | "students"
  | "rooms"
  | "leave"
  | "complaints"
  | "headcount"
  | "whatsapp"
  | "meals"
  | "scanner"
  | "inventory"
  | "waste"
  | "hostel"
  | "assets"
  | "users"
  | "notifications"
  | "reports"
  | "masters"
  | "audit"
  | "backups"
  | "settings";

export type ModuleDef = {
  key: ModuleKey;
  label: string;
  group: "Residents" | "Food" | "Hostel & assets" | "Administration";
  /** What each permission allows on this screen */
  acts: Partial<Record<Act, string>>;
  /** The portals this screen is part of, and which permissions apply there */
  portals: Partial<Record<Portal, Act[]>>;
};

export const MODULES: ModuleDef[] = [
  {
    key: "students",
    label: "Students",
    group: "Residents",
    acts: {
      view: "See the student list and profiles",
      add: "Add students and import them from Excel",
      edit: "Edit details and photos, re-admit, reset phone sign-in",
      delete: "Mark a student as having left the hostel",
    },
    portals: { admin: ["view", "add", "edit", "delete"], staff: ["view"] },
  },
  {
    key: "rooms",
    label: "Rooms & allocation",
    group: "Residents",
    acts: { view: "See rooms and who sleeps where", edit: "Allocate and release beds, change room status" },
    portals: { admin: ["view", "edit"], staff: ["view"] },
  },
  {
    key: "leave",
    label: "Leave & movement",
    group: "Residents",
    acts: {
      view: "See leave requests and who is out of the hostel",
      add: "Record check-out and check-in at the gate",
      edit: "Approve or reject leave and extensions",
    },
    portals: { admin: ["view", "add", "edit"], warden: ["view", "add"], staff: ["view", "add"] },
  },
  {
    key: "complaints",
    label: "Complaints",
    group: "Residents",
    acts: {
      view: "See complaints and their history",
      add: "Add technicians",
      edit: "Update, forward and resolve complaints; edit technicians",
      delete: "Remove technicians",
    },
    portals: { admin: ["view", "add", "edit", "delete"], warden: ["view", "edit"] },
  },
  {
    key: "headcount",
    label: "Night headcount",
    group: "Residents",
    acts: { view: "See tonight's round and the headcount", edit: "Mark rooms during the night round" },
    portals: { admin: ["view", "edit"], warden: ["view", "edit"] },
  },
  {
    key: "whatsapp",
    label: "WhatsApp to parents",
    group: "Residents",
    acts: { view: "See the WhatsApp messages waiting to be sent", edit: "Mark messages as sent or skipped" },
    portals: { warden: ["view", "edit"], staff: ["view", "edit"] },
  },
  {
    key: "meals",
    label: "Meals & menu",
    group: "Food",
    acts: { view: "See meal counts and the weekly menu", edit: "Change the weekly menu" },
    portals: { admin: ["view", "edit"], canteen: ["view", "edit"] },
  },
  {
    key: "scanner",
    label: "Meal scanner",
    group: "Food",
    acts: { view: "Scan students' meal QR codes at the counter" },
    portals: { canteen: ["view"] },
  },
  {
    key: "inventory",
    label: "Inventory",
    group: "Food",
    acts: {
      view: "See stock, items, suppliers and purchases",
      add: "Add items, suppliers and purchases",
      edit: "Issue and adjust stock, edit items, verify purchases",
      delete: "Delete purchases that are not verified yet",
    },
    portals: { admin: ["view", "add", "edit", "delete"], canteen: ["view", "add", "edit", "delete"] },
  },
  {
    key: "waste",
    label: "Food waste",
    group: "Food",
    acts: { view: "See food waste reports", add: "Record food cooked and wasted" },
    portals: { admin: ["view", "add"], canteen: ["view", "add"] },
  },
  {
    key: "hostel",
    label: "Hostel setup",
    group: "Hostel & assets",
    acts: { view: "See blocks, floors and rooms", add: "Add blocks, floors and rooms", edit: "Edit blocks and their wardens" },
    portals: { admin: ["view", "add", "edit"] },
  },
  {
    key: "assets",
    label: "Assets",
    group: "Hostel & assets",
    acts: {
      view: "See the asset register, locations and labels",
      add: "Add assets",
      edit: "Move assets, change their status and details, edit asset types and places",
    },
    portals: { admin: ["view", "add", "edit"], asset: ["view", "add", "edit"] },
  },
  {
    key: "users",
    label: "Staff & users",
    group: "Administration",
    acts: {
      view: "See staff accounts",
      add: "Create staff accounts",
      edit: "Reset passwords, change photos and roles",
      delete: "Deactivate and re-activate accounts",
    },
    portals: { admin: ["view", "add", "edit", "delete"] },
  },
  {
    key: "notifications",
    label: "Notifications",
    group: "Administration",
    acts: { view: "See SMS, email and WhatsApp messages sent", edit: "Retry messages that failed" },
    portals: { admin: ["view", "edit"] },
  },
  {
    key: "reports",
    label: "Reports",
    group: "Administration",
    acts: { view: "Open and download reports" },
    portals: { admin: ["view"] },
  },
  {
    key: "masters",
    label: "Masters",
    group: "Administration",
    acts: { view: "See drop-down lists", add: "Add values and lists", edit: "Rename and reorder values", delete: "Remove values and lists" },
    portals: { admin: ["view", "add", "edit", "delete"] },
  },
  {
    key: "audit",
    label: "Activity log",
    group: "Administration",
    acts: { view: "See who did what, and when" },
    portals: { admin: ["view"] },
  },
  {
    key: "backups",
    label: "Backups",
    group: "Administration",
    acts: { view: "See and download backups", add: "Make a backup now" },
    portals: { admin: ["view", "add"] },
  },
  {
    key: "settings",
    label: "Settings",
    group: "Administration",
    acts: { view: "See hostel settings", edit: "Change hostel settings" },
    portals: { admin: ["view", "edit"] },
  },
];

export const MODULE: Record<ModuleKey, ModuleDef> = Object.fromEntries(MODULES.map((m) => [m.key, m])) as Record<ModuleKey, ModuleDef>;
export const isModule = (v: unknown): v is ModuleKey => typeof v === "string" && v in MODULE;

/** The screens a role signing in through this portal can be given, with the permissions that apply. */
export const modulesFor = (portal: Portal) => MODULES.filter((m) => m.portals[portal]);
export const actsFor = (module: ModuleKey, portal: Portal): Act[] => MODULE[module].portals[portal] ?? [];

/** What the signed-in person may do. Sent to the browser for menus and buttons; the server checks again. */
export type Access = { full: boolean; roleName: string; perms: Partial<Record<ModuleKey, Act[]>> };
export const allows = (access: Access | null | undefined, module: ModuleKey, act: Act = "view") =>
  !!access && (access.full || !!access.perms[module]?.includes(act));

/** "You don't have permission to change Students." */
export function deniedMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  const [m, a = "view"] = code.split(".");
  if (!isModule(m)) return null;
  const act = (ACTS as readonly string[]).includes(a) ? (a as Act) : "view";
  return `Your role doesn't allow you to ${ACT_VERB[act]} ${MODULE[m].label}. Ask an administrator if you need it.`;
}

/** Colours a role can have (badge tones). */
export const ROLE_COLORS = ["ink", "violet", "sky", "green", "amber", "rose", "slate"] as const;
export type RoleColor = (typeof ROLE_COLORS)[number];

/** Solid colour of each role colour, for dots and icons. */
export const ROLE_DOT: Record<string, string> = {
  ink: "bg-ink-800",
  violet: "bg-violet-500",
  sky: "bg-sky-500",
  green: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  slate: "bg-stone-400",
};
