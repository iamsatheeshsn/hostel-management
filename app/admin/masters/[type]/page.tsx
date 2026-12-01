import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { requirePage } from "@/lib/rbac";
import { getCategory, listCategories, listMaster } from "@/lib/masters";
import { cn } from "@/lib/utils";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { MasterEditor } from "./master-editor";
import { CategorySettings, NewCategoryButton } from "../category-forms";
import { perms } from "@/lib/rbac";
import { ReadOnly } from "@/components/ui/read-only";

export const metadata: Metadata = { title: "Masters" };

export default async function MasterPage({ params, searchParams }: { params: Promise<{ type: string }>; searchParams: Promise<{ created?: string }> }) {
  await requirePage("masters");
  const may = await perms("masters");
  const def = await getCategory((await params).type);
  if (!def) notFound();
  const { created } = await searchParams;
  const [values, cats] = await Promise.all([listMaster(def.type), listCategories()]);
  const active = values.filter((v) => v.is_active).length;
  const groups = [...new Set(cats.map((c) => c.group))];

  return (
    <>
      <PageHeader
        title={def.title}
        description={def.description || undefined}
        crumbs={[{ label: "Masters", href: "/admin/masters" }, { label: def.title }]}
        actions={
          <>
            {!def.isSystem && <Badge tone="violet">Custom list</Badge>}
            {def.showOnStudent && <Badge tone="sky">On student form</Badge>}
            {!def.isActive && <Badge>Switched off</Badge>}
          </>
        }
      />
      {created && (
        <div className="mb-5 flex items-center gap-2.5 rounded-2xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800 ring-1 ring-brand-200">
          <CheckCircle2 className="size-5 text-brand-600" /> List created. Now add its values below.
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-[240px_1fr]">
        <nav className="space-y-3">
          <div className="no-scrollbar flex gap-1 overflow-x-auto xl:flex-col">
            {cats.map((m) => (
              <Link
                key={m.type}
                href={`/admin/masters/${m.type}`}
                className={cn(
                  "flex items-center justify-between gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold transition",
                  m.type === def.type ? "bg-ink-900 text-white" : "text-muted hover:bg-white hover:text-body",
                  !m.isActive && "opacity-60"
                )}
              >
                {m.title}
                {!m.isSystem && <span className={cn("size-1.5 rounded-full", m.type === def.type ? "bg-violet-300" : "bg-violet-500")} title="Custom list" />}
              </Link>
            ))}
          </div>
          {may.add && (
            <div className="hidden xl:block">
              <NewCategoryButton groups={groups} />
            </div>
          )}
        </nav>
        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5 text-sm">
              <span className="font-semibold text-body">
                {active} in use{values.length > active ? ` · ${values.length - active} switched off` : ""}
              </span>
              <span className="text-xs text-muted">Used on {def.usedIn}</span>
            </div>
            <MasterEditor type={def.type} values={values} singular={def.singular} example={def.example} can={{ add: may.add, edit: may.edit, del: may.delete }} />
          </Card>
          <p className="px-1 text-xs leading-relaxed text-muted">
            Renaming updates everywhere it appears. A value already used by records can&apos;t be deleted: switch it off instead, and it disappears from forms while old records keep it. Lower order numbers appear first in drop-downs.
          </p>
          <Card>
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
      </div>
    </>
  );
}
