import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Boxes, CheckCircle2, DoorOpen, GraduationCap, Info, Layers, ListPlus, LogOut, Ruler, Scale, Tags, Wrench } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { getCategory, listCategories, listMaster, masterCounts } from "@/lib/masters";
import { cn } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { ListSwitcher, MasterEditor } from "./master-editor";
import { CategorySettings, NewCategoryButton } from "../category-forms";
import { perms } from "@/lib/rbac";
import { ReadOnly } from "@/components/ui/read-only";

export const metadata: Metadata = { title: "Masters" };

/** Same icons as the Masters overview. */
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

export default async function MasterPage({ params, searchParams }: { params: Promise<{ type: string }>; searchParams: Promise<{ created?: string }> }) {
  await requirePage("masters");
  const may = await perms("masters");
  const def = await getCategory((await params).type);
  if (!def) notFound();
  const { created } = await searchParams;
  const [values, cats, counts] = await Promise.all([listMaster(def.type), listCategories(), masterCounts()]);
  const active = values.filter((v) => v.is_active).length;
  const off = values.length - active;
  const records = values.reduce((s, v) => s + Number(v.used || 0), 0);
  const idle = values.filter((v) => v.is_active && !v.used).length;
  const usedOn = values.filter((v) => v.is_active && v.used > 0).length;
  const groups = [...new Set(cats.map((c) => c.group))];
  const Icon = ICONS[def.type] ?? ListPlus;
  const share = (n: number) => `${(n / Math.max(1, values.length)) * 100}%`;

  return (
    <>
      <PageHeader
        title={def.title}
        description={def.description || `The ${def.singular} choices offered on forms.`}
        crumbs={[{ label: "Masters", href: "/admin/masters" }, { label: def.title }]}
        actions={may.add && <NewCategoryButton groups={groups} />}
      />

      <div className="mb-5 min-w-0">
        <ListSwitcher
          current={def.type}
          lists={cats.map((m) => ({ type: m.type, title: m.title, group: m.group, isSystem: m.isSystem, isActive: m.isActive, count: counts[m.type]?.active ?? 0 }))}
        />
      </div>

      {created && (
        <div className="mb-5 flex items-center gap-2.5 rounded-2xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800 ring-1 ring-brand-200">
          <CheckCircle2 className="size-5 shrink-0 text-brand-600" /> List created. Now add its values below.
        </div>
      )}

      {/* Summary */}
      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-start gap-4">
          <span
            className={cn(
              "grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg",
              def.isSystem ? "from-brand-400 to-brand-600 shadow-brand-500/30" : "from-violet-400 to-fuchsia-600 shadow-violet-500/30"
            )}
          >
            <Icon className="size-5" />
          </span>
          <div className="min-w-0 grow basis-56">
            <p className="text-[13px] font-semibold text-muted">
              {def.group} · {def.isSystem ? "Built-in list" : "Custom list"}
            </p>
            <p className="mt-0.5 font-display text-2xl font-semibold text-ink-900">
              <span className="num">{active}</span> in use
              {off > 0 && <span className="text-base font-medium text-muted"> · {off} switched off</span>}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone="sky">Used on {def.usedIn}</Badge>
              {def.showOnStudent && <Badge tone="violet">On student form{def.isRequired ? " · required" : ""}</Badge>}
              {!def.isActive && <Badge tone="amber">List switched off</Badge>}
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-start sm:items-end">
            <p className="num text-2xl font-semibold text-ink-900">{records}</p>
            <p className="text-xs text-muted">record{records === 1 ? "" : "s"} use these values</p>
          </div>
        </div>
        {values.length > 0 && (
          <>
            <div className="mt-4 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-canvas">
              {usedOn > 0 && <span className="bg-gradient-to-r from-brand-400 to-brand-600" style={{ width: share(usedOn) }} title={`${usedOn} in use and used by records`} />}
              {idle > 0 && <span className="bg-brand-200" style={{ width: share(idle) }} title={`${idle} in use, not used yet`} />}
              {off > 0 && <span className="bg-stone-300" style={{ width: share(off) }} title={`${off} switched off`} />}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-brand-500" />
                <span className="font-semibold text-body">Used by records</span>
                <span className="num text-muted">{usedOn}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-brand-200" />
                <span className="font-semibold text-body">Not used yet</span>
                <span className="num text-muted">{idle}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-stone-300" />
                <span className="font-semibold text-body">Switched off</span>
                <span className="num text-muted">{off}</span>
              </span>
            </div>
          </>
        )}
      </Card>

      <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-3">
          <Card className="overflow-hidden">
            <CardHeader
              title={`${def.title} · ${values.length}`}
              description={`Each ${def.singular}, in the order it appears in drop-downs`}
            />
            <MasterEditor
              type={def.type}
              values={values}
              singular={def.singular}
              example={def.example}
              showCode={def.storedAs === "code"}
              can={{ add: may.add, edit: may.edit, del: may.delete }}
            />
          </Card>
          <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-muted">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            <span>
              Renaming updates everywhere it appears. A value already used by records can&apos;t be deleted: switch it off instead, and it disappears from forms while old records keep it. Lower order numbers appear first in drop-downs.
            </span>
          </p>
        </div>
        <Card className="min-w-0">
          <CardHeader title="List settings" description={def.isSystem ? "Built-in list" : "Name, group and where this list appears"} />
          <ReadOnly when={!may.edit && !may.delete}>
            <CategorySettings
              canEdit={may.edit}
              canDelete={may.delete}
              cat={{ type: def.type, title: def.title, singular: def.singular, description: def.description, group: def.group, isSystem: def.isSystem, showOnStudent: def.showOnStudent, isRequired: def.isRequired, isActive: def.isActive }}
              groups={groups}
            />
          </ReadOnly>
        </Card>
      </div>
    </>
  );
}
