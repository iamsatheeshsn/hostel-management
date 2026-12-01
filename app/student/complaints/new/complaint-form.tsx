"use client";

import { useActionState, useState } from "react";
import { BedDouble, Building2, Send, Siren } from "lucide-react";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { PhotoPicker } from "@/components/complaints/photo-picker";
import { categoryStyle } from "@/components/complaints/meta";
import { raiseComplaintAction } from "@/app/complaint-actions";
import { cn } from "@/lib/utils";

type Asset = { id: number; label: string; category: string; broken: boolean };

export function ComplaintForm({
  categories,
  room,
  assets,
  disabled,
  initialCategory = "",
}: {
  categories: { value: string; label: string }[];
  room: { number: string; block: string } | null;
  assets: Asset[];
  disabled?: boolean;
  /** Kind of problem picked on the complaints list, if any. */
  initialCategory?: string;
}) {
  const [state, action] = useActionState(raiseComplaintAction, null);
  const e = state?.errors ?? {};
  const v = (k: string, d = "") => state?.values?.[k] ?? d;
  const [category, setCategory] = useState(v("category", initialCategory));
  const [where, setWhere] = useState(v("where", room ? "room" : "common"));
  const [urgent, setUrgent] = useState(v("priority") === "urgent");
  const inRoom = where === "room" && !!room;
  // Items of the chosen kind first, so "Electrical" shows fans and lights at the top
  const sorted = [...assets].sort((a, b) => Number(b.category === category) - Number(a.category === category) || a.label.localeCompare(b.label));

  if (disabled) return <p className="text-sm text-muted">Only current residents can raise complaints.</p>;

  return (
    <form action={action} className="space-y-5">
      <FormAlert state={state} />

      <Field label="Kind of problem" error={e.category}>
        <div role="radiogroup" aria-label="Kind of problem" className="grid grid-cols-3 gap-2">
          {categories.map((c) => {
            const { icon: Icon, cls } = categoryStyle(c.value);
            const on = category === c.value;
            return (
              <label
                key={c.value}
                className={cn(
                  "flex cursor-pointer flex-col items-center gap-1.5 rounded-[18px] px-1 py-3 text-center text-[12.5px] font-semibold transition active:scale-95",
                  on ? "bg-brand-600 text-white shadow-md shadow-brand-600/25" : "bg-canvas text-body ring-1 ring-line"
                )}
              >
                <input type="radio" name="category" value={c.value} checked={on} onChange={() => setCategory(c.value)} className="sr-only" />
                <span className={cn("grid size-9 place-items-center rounded-xl", on ? "bg-white/20 text-white" : cls)}>
                  <Icon className="size-[18px]" />
                </span>
                {c.label}
              </label>
            );
          })}
        </div>
      </Field>

      <Field label="What's wrong?" htmlFor="title" error={e.title}>
        <Input id="title" name="title" required maxLength={120} defaultValue={v("title")} placeholder="e.g. Fan is not working" invalid={!!e.title} className="h-12 rounded-2xl text-base" />
      </Field>
      <Field label="More details" htmlFor="description" error={e.description} hint="Optional: since when, what you tried">
        <Textarea id="description" name="description" rows={3} maxLength={2000} defaultValue={v("description")} placeholder="e.g. Stopped working last night, the regulator is loose" invalid={!!e.description} className="rounded-2xl text-base" />
      </Field>

      <Field label="Where?">
        <div className="grid grid-cols-2 gap-2">
          {room && (
            <label className={cn("flex cursor-pointer items-center gap-2.5 rounded-[18px] px-3.5 py-3 text-sm font-semibold transition", where === "room" ? "bg-brand-50 text-brand-800 ring-2 ring-brand-500" : "bg-canvas text-body ring-1 ring-line")}>
              <input type="radio" name="where" value="room" checked={where === "room"} onChange={() => setWhere("room")} className="sr-only" />
              <BedDouble className="size-5 shrink-0" />
              <span className="min-w-0">
                My room
                <span className="block truncate text-xs font-normal text-muted">
                  {room.number} · {room.block}
                </span>
              </span>
            </label>
          )}
          <label className={cn("flex cursor-pointer items-center gap-2.5 rounded-[18px] px-3.5 py-3 text-sm font-semibold transition", where === "common" ? "bg-brand-50 text-brand-800 ring-2 ring-brand-500" : "bg-canvas text-body ring-1 ring-line", !room && "col-span-2")}>
            <input type="radio" name="where" value="common" checked={where === "common"} onChange={() => setWhere("common")} className="sr-only" />
            <Building2 className="size-5 shrink-0" />
            <span className="min-w-0">
              Somewhere else
              <span className="block truncate text-xs font-normal text-muted">Washroom, corridor, mess…</span>
            </span>
          </label>
        </div>
      </Field>

      {inRoom && assets.length > 0 && (
        <Field label="Which item?" htmlFor="asset_id" error={e.asset_id} hint="Optional: each item in your room has a number on its tag">
          <Select id="asset_id" name="asset_id" defaultValue={v("asset_id")} invalid={!!e.asset_id} className="h-12 rounded-2xl text-base">
            <option value="">Not sure / not listed</option>
            {sorted.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
                {a.broken ? " (already reported)" : ""}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <Field label={inRoom ? "Exact spot" : "Where exactly?"} htmlFor="location_note" error={e.location_note} hint={inRoom ? "Optional, e.g. near the window" : undefined}>
        <Input
          id="location_note"
          name="location_note"
          maxLength={120}
          required={!inRoom}
          defaultValue={v("location_note")}
          placeholder={inRoom ? "e.g. Near the window" : "e.g. 2nd floor washroom, A block"}
          invalid={!!e.location_note}
          className="h-12 rounded-2xl text-base"
        />
      </Field>

      <Field label="Photos" error={e.photos} hint="A photo helps the technician bring the right part">
        <PhotoPicker name="photos" max={3} label="Take or add photo" invalid={!!e.photos} />
      </Field>

      <label className={cn("flex cursor-pointer items-center gap-3 rounded-[18px] px-4 py-3 transition", urgent ? "bg-rose-50 ring-2 ring-rose-400" : "bg-canvas ring-1 ring-line")}>
        <input type="checkbox" name="priority" value="urgent" checked={urgent} onChange={(ev) => setUrgent(ev.target.checked)} className="sr-only" />
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", urgent ? "bg-rose-500 text-white" : "bg-white text-rose-500 ring-1 ring-line")}>
          <Siren className="size-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block text-sm font-semibold", urgent ? "text-rose-700" : "text-body")}>Urgent</span>
          <span className="block text-xs text-muted">Water leaking, sparks, no power, locked out</span>
        </span>
        <span className={cn("relative h-7 w-12 shrink-0 rounded-full transition", urgent ? "bg-rose-500" : "bg-line-strong")}>
          <span className={cn("absolute top-0.5 size-6 rounded-full bg-white shadow transition-all", urgent ? "left-[22px]" : "left-0.5")} />
        </span>
      </label>

      <SubmitButton size="lg" className="h-14 w-full rounded-2xl bg-gradient-to-r from-brand-500 to-brand-700 text-base shadow-lg shadow-brand-600/30" pendingText="Sending…">
        <Send className="size-5" /> Send complaint
      </SubmitButton>
    </form>
  );
}
