"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, BedDouble, DoorOpen, LogOut } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn, today } from "@/lib/utils";
import type { FreeBed } from "@/lib/hostel";
import { allocateAction, releaseAction, vacateAction } from "../actions";

function useCloseOnSuccess(state: { ok?: boolean } | null, close: () => void) {
  useEffect(() => {
    if (state?.ok) {
      const t = setTimeout(close, 900);
      return () => clearTimeout(t);
    }
  }, [state, close]);
}

export function BedPicker({ beds, name = "bed_id" }: { beds: FreeBed[]; name?: string }) {
  const blocks = useMemo(() => [...new Set(beds.map((b) => b.block_name))], [beds]);
  const [block, setBlock] = useState(blocks[0] ?? "");
  const [selected, setSelected] = useState<number | null>(null);
  const rooms = useMemo(() => {
    const map = new Map<number, FreeBed[]>();
    beds.filter((b) => b.block_name === block).forEach((b) => map.set(b.room_id, [...(map.get(b.room_id) ?? []), b]));
    return [...map.values()];
  }, [beds, block]);

  if (!beds.length) return <p className="rounded-xl bg-saffron-50 px-4 py-3 text-sm text-saffron-700">No free beds match this student. Add rooms or free up a bed first.</p>;

  return (
    <div className="space-y-3">
      <input type="hidden" name={name} value={selected ?? ""} />
      {blocks.length > 1 && (
        <div className="flex gap-1 rounded-xl bg-canvas p-1">
          {blocks.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => {
                setBlock(b);
                setSelected(null);
              }}
              className={cn("flex-1 rounded-lg px-3 py-1.5 text-[13px] font-semibold transition", block === b ? "bg-white shadow-card" : "text-muted")}
            >
              {b}
            </button>
          ))}
        </div>
      )}
      <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
        {rooms.map((bedsInRoom) => {
          const r = bedsInRoom[0];
          return (
            <div key={r.room_id} className="rounded-xl border border-line p-2.5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-body">{r.room_number}</p>
                <p className="text-[10px] font-semibold uppercase text-muted">{r.room_type === "ac" ? "AC" : "Non-AC"}</p>
              </div>
              <p className="text-[11px] text-muted">
                {r.floor_name} · {r.occupied}/{r.capacity} filled
              </p>
              <div className="mt-2 flex gap-1.5">
                {bedsInRoom.map((b) => (
                  <button
                    key={b.bed_id}
                    type="button"
                    onClick={() => setSelected(b.bed_id)}
                    className={cn(
                      "flex h-7 flex-1 items-center justify-center gap-1 rounded-lg border text-[11px] font-bold transition",
                      selected === b.bed_id ? "border-brand-600 bg-brand-600 text-white" : "border-line-strong text-muted hover:border-brand-400 hover:text-brand-700"
                    )}
                    aria-pressed={selected === b.bed_id}
                  >
                    <BedDouble className="size-3" />
                    {b.bed_no}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AllocateButton({ studentId, beds, transfer }: { studentId: number; beds: FreeBed[]; transfer?: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(allocateAction, null);
  useCloseOnSuccess(state, () => setOpen(false));
  return (
    <>
      <Button variant={transfer ? "secondary" : "primary"} size="sm" onClick={() => setOpen(true)}>
        {transfer ? <ArrowLeftRight className="size-3.5" /> : <BedDouble className="size-3.5" />}
        {transfer ? "Transfer" : "Allocate room"}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={transfer ? "Transfer to another room" : "Allocate a room"}
        description="Only free beds in blocks that match the student are shown. A room holds at most 3 students."
      >
        <form action={action} className="space-y-4">
          <input type="hidden" name="student_id" value={studentId} />
          <FormAlert state={state} />
          <BedPicker beds={beds} />
          <Field label={transfer ? "Transfer date" : "Start date"} htmlFor="alloc-date">
            <Input id="alloc-date" name="date" type="date" defaultValue={today()} />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <SubmitButton pendingText="Saving…">{transfer ? "Transfer" : "Allocate"}</SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export function ReleaseButton({ studentId }: { studentId: number }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(releaseAction, null);
  useCloseOnSuccess(state, () => setOpen(false));
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <DoorOpen className="size-3.5" /> Release bed
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Release bed" description="The student stays a resident but no longer has a bed. Use this before re-allocating later.">
        <form action={action} className="space-y-4">
          <input type="hidden" name="student_id" value={studentId} />
          <FormAlert state={state} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date" htmlFor="rel-date">
              <Input id="rel-date" name="date" type="date" defaultValue={today()} />
            </Field>
            <Field label="Reason" htmlFor="rel-reason">
              <Input id="rel-reason" name="reason" placeholder="e.g. Room repair" />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <SubmitButton pendingText="Releasing…">Release bed</SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export function VacateButton({ studentId, name, reasons }: { studentId: number; name: string; reasons: { value: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(vacateAction, null);
  useCloseOnSuccess(state, () => setOpen(false));
  return (
    <>
      <Button variant="secondary" size="sm" className="text-rose-600 hover:border-rose-300 hover:bg-rose-50" onClick={() => setOpen(true)}>
        <LogOut className="size-3.5" /> Left hostel
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`${name} is leaving the hostel`} description="The bed is freed, meals stop, and the student's and parent's logins are deactivated. History is kept.">
        <form action={action} className="space-y-4">
          <input type="hidden" name="student_id" value={studentId} />
          <FormAlert state={state} />
          <Field label="Leaving date" htmlFor="vac-date" required error={state?.errors?.date}>
            <Input id="vac-date" name="date" type="date" defaultValue={today()} invalid={!!state?.errors?.date} />
          </Field>
          <Field label="Reason" htmlFor="vac-reason" required error={state?.errors?.reason}>
            <Select id="vac-reason" name="reason" defaultValue={reasons[0]?.value} invalid={!!state?.errors?.reason}>
              {reasons.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <SubmitButton variant="danger" pendingText="Saving…">
              Confirm leaving
            </SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}
