"use client";

import { useActionState, useState } from "react";
import { BedDouble, Building2, Check, Send, Siren } from "lucide-react";
import { Field, FormAlert, Input, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { PhotoPicker } from "@/components/complaints/photo-picker";
import { categoryStyle } from "@/components/complaints/meta";
import { AppCard } from "@/components/student/ui";
import { raiseComplaintAction } from "@/app/complaint-actions";
import { cn } from "@/lib/utils";

type Asset = { id: number; label: string; category: string; broken: boolean };

/** Common problems for each kind, to fill the title with one tap. */
const SUGGEST: Record<string, string[]> = {
  electrical: ["Fan not working", "Light not working", "Switch broken", "Plug point not working"],
  plumbing: ["Tap leaking", "No water", "Drain blocked", "Flush not working"],
  furniture: ["Bed broken", "Cupboard lock broken", "Chair broken", "Table drawer stuck"],
  cleaning: ["Room not cleaned", "Washroom dirty", "Dustbin not emptied"],
  internet: ["Wi-Fi not working", "Wi-Fi very slow", "Can't connect to Wi-Fi"],
};

/** Numbered heading of each step; turns into a tick once the step is filled in. */
function Step({ n, title, sub, done, children }: { n: number; title: string; sub?: string; done?: boolean; children: React.ReactNode }) {
  return (
    <AppCard className="p-4">
      <div className="mb-3.5 flex items-center gap-3">
        <span
          className={cn(
            "grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold transition",
            done ? "bg-brand-600 text-white shadow-sm shadow-brand-600/30" : "bg-canvas text-muted ring-1 ring-line"
          )}
        >
          {done ? <Check className="size-4" /> : n}
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold leading-tight text-body">{title}</p>
          {sub && <p className="text-[12px] text-muted">{sub}</p>}
        </div>
      </div>
      {children}
    </AppCard>
  );
}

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
  const [title, setTitle] = useState(v("title"));
  const [where, setWhere] = useState(v("where", room ? "room" : "common"));
  const [asset, setAsset] = useState(v("asset_id"));
  const [spot, setSpot] = useState(v("location_note"));
  const [urgent, setUrgent] = useState(v("priority") === "urgent");
  const inRoom = where === "room" && !!room;
  // Items of the chosen kind first, so "Electrical" shows fans and lights at the top
  const sorted = [...assets].sort((a, b) => Number(b.category === category) - Number(a.category === category) || a.label.localeCompare(b.label));
  const suggestions = SUGGEST[category] ?? [];
  const [showAll, setShowAll] = useState(false);
  // Only items of the chosen kind, unless the student asks for all (or none match)
  const matching = sorted.filter((a) => a.category === category);
  const visible = showAll || !matching.length ? sorted : sorted.filter((a) => a.category === category || String(a.id) === asset);

  if (disabled)
    return (
      <AppCard className="p-5">
        <p className="text-sm text-muted">Only current residents can raise complaints.</p>
      </AppCard>
    );

  const choice = (on: boolean) =>
    cn(
      "flex cursor-pointer items-center gap-2.5 rounded-[18px] px-3.5 py-3 text-sm font-semibold transition active:scale-[0.98]",
      on ? "bg-brand-50 text-brand-800 ring-2 ring-brand-500" : "bg-canvas text-body ring-1 ring-line"
    );

  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />

      {/* 1. Kind */}
      <Step n={1} title="What kind of problem?" done={!!category}>
        <div role="radiogroup" aria-label="Kind of problem" className="grid grid-cols-3 gap-2">
          {categories.map((c) => {
            const { icon: Icon, cls } = categoryStyle(c.value);
            const on = category === c.value;
            return (
              <label
                key={c.value}
                className={cn(
                  "flex cursor-pointer flex-col items-center gap-1.5 rounded-[18px] px-1 py-3 text-center text-[12.5px] font-semibold transition active:scale-95",
                  on ? "bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-600/30" : "bg-canvas text-body ring-1 ring-line"
                )}
              >
                <input type="radio" name="category" value={c.value} checked={on} onChange={() => setCategory(c.value)} className="sr-only" />
                <span className={cn("grid size-10 place-items-center rounded-[14px]", on ? "bg-white/20 text-white" : cls)}>
                  <Icon className="size-5" />
                </span>
                <span className="w-full leading-tight">{c.label}</span>
              </label>
            );
          })}
        </div>
        {e.category && <p className="mt-2 text-xs font-medium text-rose-600">{e.category}</p>}
      </Step>

      {/* 2. Describe */}
      <Step n={2} title="What's wrong?" sub="A few words are enough" done={title.trim().length >= 3}>
        <div className="space-y-3">
          <Field label="In short" htmlFor="title" error={e.title}>
            <Input
              id="title"
              name="title"
              required
              maxLength={120}
              value={title}
              onChange={(ev) => setTitle(ev.target.value)}
              placeholder="e.g. Fan is not working"
              invalid={!!e.title}
              className="h-12 rounded-2xl text-base"
            />
          </Field>
          {suggestions.length > 0 && (
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setTitle(s)}
                  className={cn(
                    "shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition active:scale-95",
                    title === s ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-700 ring-1 ring-brand-100"
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
          <Field label="More details" htmlFor="description" error={e.description} hint="Optional: since when, what you tried">
            <Textarea
              id="description"
              name="description"
              rows={3}
              maxLength={2000}
              defaultValue={v("description")}
              placeholder="e.g. Stopped working last night, the regulator is loose"
              invalid={!!e.description}
              className="rounded-2xl text-base"
            />
          </Field>
        </div>
      </Step>

      {/* 3. Where */}
      <Step n={3} title="Where is it?" done={inRoom || spot.trim().length >= 3}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {room && (
              <label className={choice(where === "room")}>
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
            <label className={cn(choice(where === "common"), !room && "col-span-2")}>
              <input type="radio" name="where" value="common" checked={where === "common"} onChange={() => setWhere("common")} className="sr-only" />
              <Building2 className="size-5 shrink-0" />
              <span className="min-w-0">
                Somewhere else
                <span className="block truncate text-xs font-normal text-muted">Washroom, corridor, mess…</span>
              </span>
            </label>
          </div>

          {inRoom && assets.length > 0 && (
            <div>
              <p className="mb-1.5 text-[13px] font-semibold text-body">Which item?</p>
              <div role="radiogroup" aria-label="Which item" className="flex flex-wrap gap-2">
                <label className={cn("cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition active:scale-95", !asset ? "bg-ink-900 text-white" : "bg-canvas text-muted ring-1 ring-line")}>
                  <input type="radio" name="asset_id" value="" checked={!asset} onChange={() => setAsset("")} className="sr-only" />
                  Not sure
                </label>
                {visible.map((a) => {
                  const on = asset === String(a.id);
                  const match = !!category && a.category === category;
                  return (
                    <label
                      key={a.id}
                      className={cn(
                        "cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition active:scale-95",
                        on ? "bg-brand-600 text-white shadow-sm" : match ? "bg-brand-50 text-brand-800 ring-1 ring-brand-200" : "bg-canvas text-body ring-1 ring-line"
                      )}
                    >
                      <input type="radio" name="asset_id" value={a.id} checked={on} onChange={() => setAsset(String(a.id))} className="sr-only" />
                      {a.label}
                      {a.broken && <span className={cn("ml-1 text-[10.5px]", on ? "text-white/75" : "text-amber-600")}>· reported</span>}
                    </label>
                  );
                })}
                {visible.length < sorted.length && (
                  <button type="button" onClick={() => setShowAll(true)} className="rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-brand-700 underline-offset-2 active:underline">
                    Show all {sorted.length} items
                  </button>
                )}
              </div>
              {e.asset_id ? (
                <p className="mt-1.5 text-xs font-medium text-rose-600">{e.asset_id}</p>
              ) : (
                <p className="mt-1.5 text-xs text-muted">Each item in your room has its number on a tag.</p>
              )}
            </div>
          )}

          <Field label={inRoom ? "Exact spot" : "Where exactly?"} htmlFor="location_note" error={e.location_note} hint={inRoom ? "Optional" : undefined}>
            <Input
              id="location_note"
              name="location_note"
              maxLength={120}
              required={!inRoom}
              value={spot}
              onChange={(ev) => setSpot(ev.target.value)}
              placeholder={inRoom ? "e.g. Near the window" : "e.g. 2nd floor washroom, A block"}
              invalid={!!e.location_note}
              className="h-12 rounded-2xl text-base"
            />
          </Field>
        </div>
      </Step>

      {/* 4. Photos */}
      <Step n={4} title="Add a photo" sub="Optional: helps the technician bring the right part">
        <PhotoPicker name="photos" max={3} label="Take or add photo" invalid={!!e.photos} />
        {e.photos && <p className="mt-1.5 text-xs font-medium text-rose-600">{e.photos}</p>}
      </Step>

      {/* Urgent */}
      <label
        className={cn("flex cursor-pointer items-center gap-3 rounded-[22px] px-4 py-3.5 shadow-sm transition", urgent ? "bg-rose-50 ring-2 ring-rose-400" : "bg-white ring-1 ring-line/70")}
      >
        <input type="checkbox" name="priority" value="urgent" checked={urgent} onChange={(ev) => setUrgent(ev.target.checked)} className="sr-only" />
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-[14px]", urgent ? "bg-rose-500 text-white" : "bg-rose-50 text-rose-500")}>
          <Siren className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block text-[15px] font-semibold", urgent ? "text-rose-700" : "text-body")}>It&apos;s urgent</span>
          <span className="block text-xs text-muted">Water leaking, sparks, no power, locked out</span>
        </span>
        <span className={cn("relative h-7 w-12 shrink-0 rounded-full transition", urgent ? "bg-rose-500" : "bg-line-strong")}>
          <span className={cn("absolute top-0.5 size-6 rounded-full bg-white shadow transition-all", urgent ? "left-[22px]" : "left-0.5")} />
        </span>
      </label>

      <div className="space-y-2 pt-1">
        <SubmitButton
          size="lg"
          className={cn(
            "h-14 w-full rounded-2xl text-base shadow-lg",
            urgent ? "bg-gradient-to-r from-rose-500 to-rose-700 shadow-rose-600/30" : "bg-gradient-to-r from-brand-500 to-brand-700 shadow-brand-600/30"
          )}
          pendingText="Sending…"
        >
          <Send className="size-5" /> {urgent ? "Send urgent complaint" : "Send complaint"}
        </SubmitButton>
        <p className="text-center text-xs text-muted">The warden is told straight away. You get an alert at every step.</p>
      </div>
    </form>
  );
}
