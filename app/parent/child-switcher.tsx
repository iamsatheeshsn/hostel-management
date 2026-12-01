import Link from "next/link";
import type { Child } from "@/lib/parent";
import { cn } from "@/lib/utils";
import { StudentPhoto } from "@/components/student-photo";

/** App-style chips to switch between children, shown only when a parent has more than one in the hostel. */
export function ChildSwitcher({ children, current, path }: { children: Child[]; current: number; path: string }) {
  if (children.length < 2) return null;
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {children.map((c) => {
        const on = c.id === current;
        return (
          <Link
            key={c.id}
            href={`${path}?child=${c.id}`}
            aria-current={on ? "true" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-3.5 text-[13.5px] font-semibold shadow-sm transition active:scale-95",
              on ? "bg-ink-900 text-white shadow-md" : "bg-white text-body ring-1 ring-line"
            )}
          >
            <StudentPhoto id={c.id} name={c.full_name} v={c.photo_v} size="sm" className={on ? "ring-2 ring-white/70" : undefined} />
            {c.full_name.split(" ")[0]}
          </Link>
        );
      })}
    </div>
  );
}
