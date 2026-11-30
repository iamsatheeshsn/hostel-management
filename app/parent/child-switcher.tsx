import Link from "next/link";
import type { Child } from "@/lib/parent";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/misc";

/** Tabs to switch between children, shown only when a parent has more than one in the hostel. */
export function ChildSwitcher({ children, current, path }: { children: Child[]; current: number; path: string }) {
  if (children.length < 2) return null;
  return (
    <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto">
      {children.map((c) => (
        <Link
          key={c.id}
          href={`${path}?child=${c.id}`}
          className={cn("flex items-center gap-2.5 whitespace-nowrap rounded-2xl border px-3 py-2 text-sm font-semibold transition", c.id === current ? "border-ink-900 bg-ink-900 text-white" : "border-line bg-white text-body hover:border-line-strong")}
        >
          <Avatar name={c.full_name} size="sm" />
          {c.full_name.split(" ")[0]}
        </Link>
      ))}
    </div>
  );
}
