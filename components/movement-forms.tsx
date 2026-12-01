"use client";

import { useActionState, useEffect, useState } from "react";
import { Check, DoorOpen, Home, LogOut, Search, X } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, ResultText, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { checkInAction, checkOutAction, decideLeaveAction } from "@/app/leave-actions";

function useClose(ok: boolean | undefined, close: () => void) {
  useEffect(() => {
    if (ok) {
      const t = setTimeout(close, 700);
      return () => clearTimeout(t);
    }
  }, [ok, close]);
}

export function DecideButtons({ id, name }: { id: number; name: string }) {
  const [mode, setMode] = useState<"approve" | "reject" | null>(null);
  const [state, action] = useActionState(decideLeaveAction, null);
  useClose(state?.ok, () => setMode(null));
  return (
    <>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" className="text-rose-600 hover:border-rose-300 hover:bg-rose-50" onClick={() => setMode("reject")}>
          <X className="size-3.5" /> Reject
        </Button>
        <Button size="sm" onClick={() => setMode("approve")}>
          <Check className="size-3.5" /> Approve
        </Button>
      </div>
      <Dialog
        open={!!mode}
        onClose={() => setMode(null)}
        title={mode === "approve" ? `Approve leave for ${name}` : `Reject leave for ${name}`}
        description={mode === "approve" ? "Meals in this period are cancelled, and the student and parent are told." : "The student and parent are told, with your reason."}
      >
        <form action={action} className="space-y-4">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="decision" value={mode ?? ""} />
          <FormAlert state={state} />
          <Field label={mode === "approve" ? "Note (optional)" : "Reason"} htmlFor="note" error={state?.errors?.note}>
            <Textarea id="note" name="note" rows={2} placeholder={mode === "approve" ? "e.g. Return before 8 PM" : "e.g. Exams on Monday"} invalid={!!state?.errors?.note} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setMode(null)}>
              Cancel
            </Button>
            <SubmitButton variant={mode === "approve" ? "primary" : "danger"} pendingText="Saving…">
              {mode === "approve" ? "Approve" : "Reject"}
            </SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export function CheckOutButton({ studentId, leaveId, name }: { studentId: number; leaveId: number | null; name: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(checkOutAction, null);
  useClose(state?.ok, () => setOpen(false));
  return (
    <>
      {/* Big on phones (used at the gate), compact from sm up */}
      <Button size="lg" className="w-full sm:h-10 sm:w-auto sm:px-4 sm:text-sm" onClick={() => setOpen(true)}>
        <DoorOpen className="size-4" /> Check out
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`${name} is leaving now`} description="The time is recorded and the parent is told.">
        <form action={action} className="space-y-4">
          <input type="hidden" name="student_id" value={studentId} />
          <input type="hidden" name="leave_id" value={leaveId ?? ""} />
          <FormAlert state={state} />
          <Field label="Note (optional)" htmlFor="out-note">
            <Input id="out-note" name="note" placeholder="e.g. Picked up by father" />
          </Field>
          <SubmitButton className="w-full" pendingText="Saving…">
            <LogOut className="size-4" /> Confirm check-out
          </SubmitButton>
        </form>
      </Dialog>
    </>
  );
}

export function CheckInButton({ studentId, name }: { studentId: number; name: string }) {
  const [state, action] = useActionState(checkInAction, null);
  return (
    <form action={action} className="flex w-full flex-col items-stretch gap-1 sm:w-auto sm:items-end">
      <input type="hidden" name="student_id" value={studentId} />
      {/* Big on phones (used at the gate), compact from sm up */}
      <SubmitButton size="lg" variant="dark" className="w-full sm:h-10 sm:w-auto sm:px-4 sm:text-sm" pendingText="Saving…" aria-label={`Check in ${name}`}>
        <Home className="size-4" /> Check in
      </SubmitButton>
      <ResultText state={state} className="sm:max-w-56 sm:text-right" />
    </form>
  );
}

type Found = { id: number; full_name: string; reg_no: string; room_number: string | null };

/** Student leaving without approved leave (e.g. hospital, emergency). */
export function UnplannedExit({ search }: { search: (q: string) => Promise<Found[]> }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const [pick, setPick] = useState<Found | null>(null);
  const [state, action] = useActionState(checkOutAction, null);
  useClose(state?.ok, () => {
    setOpen(false);
    setPick(null);
    setQ("");
  });
  useEffect(() => {
    if (q.trim().length < 2) return setFound([]);
    const t = setTimeout(() => search(q).then(setFound), 250);
    return () => clearTimeout(t);
  }, [q, search]);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <DoorOpen className="size-4" /> Unplanned exit
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Student leaving without approved leave" description="For emergencies such as a hospital visit. The admin and parent are told.">
        {!pick ? (
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
              <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, register number or room" className="pl-10" />
            </div>
            <ul className="divide-y divide-line">
              {found.map((s) => (
                <li key={s.id}>
                  <button onClick={() => setPick(s)} className="flex w-full items-center justify-between px-2 py-2.5 text-left hover:bg-canvas">
                    <span className="text-sm font-semibold text-body">{s.full_name}</span>
                    <span className="text-xs text-muted">
                      {s.reg_no}
                      {s.room_number ? ` · ${s.room_number}` : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <form action={action} className="space-y-4">
            <input type="hidden" name="student_id" value={pick.id} />
            <FormAlert state={state} />
            <p className="rounded-xl bg-canvas px-4 py-3 text-sm">
              <b>{pick.full_name}</b> · {pick.reg_no}
              <button type="button" onClick={() => setPick(null)} className="ml-2 text-xs font-semibold text-brand-700">
                Change
              </button>
            </p>
            <Field label="Reason" htmlFor="ux-note">
              <Textarea id="ux-note" name="note" rows={2} placeholder="e.g. Taken to hospital with fever" />
            </Field>
            <SubmitButton className="w-full" pendingText="Saving…">
              <LogOut className="size-4" /> Check out now
            </SubmitButton>
          </form>
        )}
      </Dialog>
    </>
  );
}
