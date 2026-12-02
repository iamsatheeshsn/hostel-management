import Link from "next/link";
import { ArrowDownToLine, PackagePlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { LinkButton } from "@/components/ui/button";
import { perms } from "@/lib/rbac";

const TABS: { key: string; label: string; href: string; needs?: "edit" }[] = [
  { key: "stock", label: "Stock", href: "/canteen/inventory" },
  { key: "purchases", label: "Purchases", href: "/canteen/inventory/purchases" },
  { key: "count", label: "Stock count", href: "/canteen/inventory/count", needs: "edit" },
  { key: "items", label: "Items & suppliers", href: "/canteen/inventory/items" },
];

export async function InventoryHeader({ active, title, description }: { active: string; title: string; description: string }) {
  const may = await perms("inventory");
  return (
    <div className="mb-6 animate-fade-up space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] font-semibold leading-tight tracking-tight text-ink-900 sm:text-[32px]">{title}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {may.edit && (
            <LinkButton href="/canteen/inventory/issue" variant="secondary">
              <ArrowDownToLine className="size-4" /> Issue to kitchen
            </LinkButton>
          )}
          {may.add && (
            <LinkButton href="/canteen/inventory/purchases/new">
              <PackagePlus className="size-4" /> New purchase
            </LinkButton>
          )}
        </div>
      </div>
      <nav className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line">
        {TABS.filter((t) => !t.needs || may[t.needs]).map((t) => (
          <Link
            key={t.key}
            href={t.href}
            className={cn(
              "relative whitespace-nowrap px-4 py-2.5 text-sm font-semibold transition",
              active === t.key ? "text-ink-900" : "text-muted hover:text-body"
            )}
          >
            {t.label}
            {active === t.key && <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-saffron-500" />}
          </Link>
        ))}
      </nav>
    </div>
  );
}
