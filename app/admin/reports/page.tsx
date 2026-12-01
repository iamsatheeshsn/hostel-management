import type { Metadata } from "next";
import Link from "next/link";
import { BedDouble, BookUser, Boxes, Wrench, ChevronRight, ClipboardList, DoorOpen, MessageCircle, Package, Receipt, Scale, UtensilsCrossed } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { REPORTS } from "@/lib/reports";
import { PageHeader } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Reports" };

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  occupancy: BedDouble,
  students: BookUser,
  leave: DoorOpen,
  meal_daily: UtensilsCrossed,
  meal_student: ClipboardList,
  waste: Scale,
  stock: Package,
  purchases: Receipt,
  messages: MessageCircle,
  complaints: Wrench,
  assets: Boxes,
};

const GROUP_STYLE: Record<string, { icon: string; head: string; text: string }> = {
  Residents: { icon: "from-violet-400 to-fuchsia-600 shadow-violet-500/30", head: "from-violet-50", text: "text-violet-700" },
  Food: { icon: "from-amber-300 to-orange-500 shadow-amber-500/30", head: "from-amber-50", text: "text-amber-700" },
  Canteen: { icon: "from-sky-400 to-blue-600 shadow-sky-500/30", head: "from-sky-50", text: "text-sky-700" },
  Office: { icon: "from-emerald-400 to-teal-600 shadow-emerald-500/30", head: "from-emerald-50", text: "text-emerald-700" },
  "Complaints & assets": { icon: "from-rose-400 to-pink-600 shadow-rose-500/30", head: "from-rose-50", text: "text-rose-700" },
};
const fallback = GROUP_STYLE.Office;

export default async function ReportsPage() {
  await requirePage("reports");
  const groups = [...new Set(REPORTS.map((r) => r.group))];
  return (
    <>
      <PageHeader title="Reports" description="Open any report on screen, choose the dates, then download it as Excel or print / save it as PDF." />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        {groups.map((g) => {
          const st = GROUP_STYLE[g] ?? fallback;
          const list = REPORTS.filter((r) => r.group === g);
          return (
            <section key={g} className="overflow-hidden rounded-[22px] border border-line/80 bg-white shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)]">
              <div className={`flex items-center justify-between border-b border-line/80 bg-gradient-to-r ${st.head} to-white px-5 py-3.5`}>
                <h2 className={`font-display text-lg font-semibold ${st.text}`}>{g}</h2>
                <span className="text-xs font-semibold text-muted">
                  {list.length} report{list.length === 1 ? "" : "s"}
                </span>
              </div>
              <ul className="divide-y divide-line/80">
                {list.map((r) => {
                  const Icon = ICONS[r.key] ?? ClipboardList;
                  return (
                    <li key={r.key}>
                      <Link href={`/admin/reports/${r.key}`} className="group flex items-start gap-4 px-5 py-4 transition hover:bg-canvas/60">
                        <span className={`grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${st.icon}`}>
                          <Icon className="size-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-ink-900 group-hover:text-brand-700">{r.title}</p>
                          <p className="mt-0.5 text-sm text-muted">{r.description}</p>
                          <p className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-bold uppercase tracking-wider">
                            <span className="rounded-full bg-canvas px-2 py-0.5 text-muted ring-1 ring-line">{r.range ? "Choose dates" : "Current snapshot"}</span>
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 ring-1 ring-emerald-100">Excel</span>
                            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-700 ring-1 ring-rose-100">PDF</span>
                          </p>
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
    </>
  );
}
