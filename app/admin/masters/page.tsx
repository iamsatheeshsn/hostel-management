import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, Boxes, Building2, ChevronRight, Clock, DoorOpen, GraduationCap, HardHat, Layers, ListPlus, LogOut, MapPin, Package, Ruler, Scale, ShieldCheck, Store, Tags, Wrench } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { listCategories, masterCounts } from "@/lib/masters";
import { PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { NewCategoryButton } from "./category-forms";
import { perms } from "@/lib/rbac";

export const metadata: Metadata = { title: "Masters" };

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  course: GraduationCap,
  department: Layers,
  item_category: Tags,
  unit: Ruler,
  waste_reason: Scale,
  leave_type: DoorOpen,
  exit_reason: LogOut,
  complaint_category: Wrench,
  asset_category: Boxes,
};

const OTHER = [
  { href: "/admin/hostel", icon: Building2, title: "Blocks, floors & rooms", text: "Hostel structure, room types and bed counts", group: "Hostel" },
  { href: "/admin/rooms", icon: BedDouble, title: "Room status", text: "Mark rooms active, under maintenance or blocked", group: "Hostel" },
  { href: "/canteen/inventory/items", icon: Package, title: "Canteen items", text: "Item names, units, minimum stock, perishable", group: "Canteen" },
  { href: "/canteen/inventory/items", icon: Store, title: "Suppliers", text: "Shops and vendors with contact and GST", group: "Canteen" },
  { href: "/admin/settings", icon: Clock, title: "Meal timings", text: "Breakfast, lunch, snacks and dinner windows", group: "Food" },
  { href: "/admin/users", icon: ShieldCheck, title: "Staff accounts", text: "Admins, wardens, canteen staff, hostel staff and asset managers", group: "Office" },
  { href: "/admin/complaints/technicians", icon: HardHat, title: "Technicians", text: "Electricians, plumbers and others who get complaints", group: "Complaints" },
  { href: "/asset/setup", icon: Boxes, title: "Asset types", text: "Kinds of assets and their number prefixes", group: "Assets" },
  { href: "/asset/setup", icon: MapPin, title: "Places", text: "Kitchen, dining hall, store and other locations", group: "Assets" },
];

const GROUP_TINTS = [
  { icon: "from-brand-400 to-brand-600 shadow-brand-500/30", head: "from-brand-50", text: "text-brand-800" },
  { icon: "from-amber-300 to-orange-500 shadow-amber-500/30", head: "from-amber-50", text: "text-amber-700" },
  { icon: "from-sky-400 to-blue-600 shadow-sky-500/30", head: "from-sky-50", text: "text-sky-700" },
  { icon: "from-rose-400 to-pink-600 shadow-rose-500/30", head: "from-rose-50", text: "text-rose-700" },
  { icon: "from-teal-400 to-emerald-600 shadow-teal-500/30", head: "from-teal-50", text: "text-teal-700" },
];

export default async function MastersPage() {
  await requirePage("masters");
  const may = await perms("masters");
  const [cats, counts] = await Promise.all([listCategories(), masterCounts()]);
  const groups = [...new Set(cats.map((c) => c.group))];
  return (
    <>
      <PageHeader
        title="Masters"
        description="The lists of choices the app uses. Change them here and every form, check and report follows. Create your own lists too."
        actions={may.add && <NewCategoryButton groups={groups} />}
      />
      <div className="space-y-8">
        <div className="grid items-start gap-6 xl:grid-cols-2 2xl:grid-cols-3">
          {groups.map((g, gi) => {
            const tint = GROUP_TINTS[gi % GROUP_TINTS.length];
            const list = cats.filter((m) => m.group === g);
            return (
              <section key={g} className="overflow-hidden rounded-[22px] border border-line/80 bg-white shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)]">
                <div className={`flex items-center justify-between border-b border-line/80 bg-gradient-to-r ${tint.head} to-white px-5 py-3.5`}>
                  <h2 className={`font-display text-lg font-semibold ${tint.text}`}>{g}</h2>
                  <span className="text-xs font-semibold text-muted">
                    {list.length} list{list.length === 1 ? "" : "s"}
                  </span>
                </div>
                <ul className="divide-y divide-line/80">
                  {list.map((m) => {
                    const Icon = ICONS[m.type] ?? ListPlus;
                    const c = counts[m.type] ?? { total: 0, active: 0 };
                    return (
                      <li key={m.type}>
                        <Link href={`/admin/masters/${m.type}`} className={`group flex items-start gap-4 px-5 py-4 transition hover:bg-canvas/60 ${m.isActive ? "" : "opacity-60"}`}>
                          <span className={`grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${m.isSystem ? tint.icon : "from-violet-400 to-fuchsia-600 shadow-violet-500/30"}`}>
                            <Icon className="size-5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="font-semibold text-ink-900 group-hover:text-brand-700">{m.title}</p>
                              <p className="num text-xl font-semibold text-ink-900">{c.active}</p>
                            </div>
                            <p className="mt-0.5 text-sm text-muted">{m.description || `Values for ${m.title.toLowerCase()}.`}</p>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {!m.isSystem && <Badge tone="violet">Custom</Badge>}
                              {m.showOnStudent && <Badge tone="sky">On student form{m.isRequired ? " · required" : ""}</Badge>}
                              {!m.isActive && <Badge>Switched off</Badge>}
                              {c.total > c.active && <Badge>{c.total - c.active} values off</Badge>}
                            </div>
                          </div>
                          <ChevronRight className="mt-1 size-4 shrink-0 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
        <section>
          <h2 className="mb-1 font-display text-lg font-semibold text-ink-900">Other master data</h2>
          <p className="mb-3 text-sm text-muted">These have their own screens with more details.</p>
          <div className="grid gap-3 md:grid-cols-[repeat(auto-fill,minmax(300px,1fr))]">
            {OTHER.map(({ href, icon: Icon, title, text, group }) => (
              <Link key={title} href={href} className="group flex items-center gap-3 rounded-2xl border border-line bg-white p-4 transition hover:shadow-card">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-canvas text-ink-400">
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-body">{title}</p>
                  <p className="truncate text-xs text-muted">
                    {group} · {text}
                  </p>
                </div>
                <ChevronRight className="size-4 text-ink-300" />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
