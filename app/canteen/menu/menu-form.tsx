"use client";

import { useActionState } from "react";
import { Card } from "@/components/ui/card";
import { FormAlert } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import { saveMenuAction } from "../waste/actions";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function MenuForm({ meals, menu, todayIdx }: { meals: { code: string; name: string }[]; menu: Record<string, string>; todayIdx: number }) {
  const [state, action] = useActionState(saveMenuAction, null);
  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr>
              <th className="w-32 border-b border-line bg-canvas/60 px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-muted">Day</th>
              {meals.map((m) => (
                <th key={m.code} className="border-b border-line bg-canvas/60 px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-muted">
                  {m.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS.map((d, i) => (
              <tr key={d} className={cn(i + 1 === todayIdx && "bg-saffron-50/60")}>
                <td className="border-b border-line px-4 py-2 align-top">
                  <p className="pt-2 font-semibold text-body">{d}</p>
                  {i + 1 === todayIdx && <p className="text-[11px] font-bold uppercase text-saffron-700">Today</p>}
                </td>
                {meals.map((m) => (
                  <td key={m.code} className="border-b border-line px-2 py-2 align-top">
                    <textarea
                      name={`${i + 1}_${m.code}`}
                      defaultValue={menu[`${i + 1}_${m.code}`] ?? ""}
                      rows={2}
                      placeholder="Dishes, separated by commas"
                      className="w-full resize-none rounded-xl border border-transparent bg-transparent px-2.5 py-2 text-[13px] leading-snug text-body placeholder:text-ink-300 hover:border-line focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div className="flex justify-end">
        <SubmitButton pendingText="Saving…">Save menu</SubmitButton>
      </div>
    </form>
  );
}
