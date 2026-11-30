import { Check, Clock, Minus, Utensils, X } from "lucide-react";
import type { MealState } from "@/lib/student";
import { cn } from "@/lib/utils";

export const MEAL_STATE: Record<MealState, { label: string; cls: string; icon: React.ComponentType<{ className?: string }> }> = {
  served: { label: "Taken", cls: "bg-brand-600 text-white", icon: Check },
  serving: { label: "Serving now", cls: "bg-saffron-400 text-ink-900", icon: Utensils },
  booked: { label: "Booked", cls: "bg-brand-50 text-brand-700 ring-1 ring-brand-200", icon: Clock },
  missed: { label: "Missed", cls: "bg-rose-50 text-rose-700 ring-1 ring-rose-200", icon: X },
  skipped: { label: "Not booked", cls: "bg-stone-100 text-stone-500", icon: Minus },
  unmarked: { label: "Not marked yet", cls: "bg-stone-100 text-stone-500", icon: Minus },
};

export function MealDot({ state, title }: { state: MealState; title?: string }) {
  const s = MEAL_STATE[state];
  const Icon = s.icon;
  return (
    <span title={title ?? s.label} className={cn("grid size-8 place-items-center rounded-xl", s.cls)}>
      <Icon className="size-4" />
    </span>
  );
}
