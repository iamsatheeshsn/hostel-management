"use client";

import { useActionState, useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { Field, FormAlert, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Dialog } from "@/components/ui/dialog";
import { studentRespondAction } from "@/app/complaint-actions";

/** "Fixed" / "Not fixed" once the warden marks the work done. */
export function ConfirmFix({ id, autoCloseDays }: { id: number; autoCloseDays: number }) {
  const [state, action] = useActionState(studentRespondAction, null);
  const [open, setOpen] = useState(false);
  const [reopenState, reopen] = useActionState(studentRespondAction, null);
  return (
    <div className="space-y-3">
      <FormAlert state={state} />
      {!state?.ok && (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <form action={action}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="action" value="confirm" />
              <SubmitButton size="lg" className="h-14 w-full rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-base shadow-lg shadow-emerald-600/25" pendingText="Saving…">
                <Check className="size-5" /> Fixed
              </SubmitButton>
            </form>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-rose-50 text-base font-semibold text-rose-600 ring-1 ring-rose-200 transition active:scale-95"
            >
              <RotateCcw className="size-5" /> Not fixed
            </button>
          </div>
          <p className="text-center text-xs text-muted">If you don&apos;t answer, it closes by itself after {autoCloseDays} days.</p>
        </>
      )}
      <Dialog open={open && !reopenState?.ok} onClose={() => setOpen(false)} title="Still not fixed?" description="Tell the warden what is still wrong. The complaint goes back to them.">
        <form action={reopen} className="space-y-4">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="action" value="reopen" />
          <FormAlert state={reopenState} />
          <Field label="What's still wrong?" htmlFor="reason" error={reopenState?.errors?.reason}>
            <Textarea id="reason" name="reason" maxLength={500} rows={3} required placeholder="e.g. The fan works but makes a loud noise" invalid={!!reopenState?.errors?.reason} className="rounded-2xl text-base" />
          </Field>
          <SubmitButton className="w-full" pendingText="Sending…">
            Send back to the warden
          </SubmitButton>
        </form>
      </Dialog>
      {reopenState?.ok && <FormAlert state={reopenState} />}
    </div>
  );
}

/** Withdraws a complaint the office hasn't started on. */
export function CancelComplaint({ id }: { id: number }) {
  const [state, action] = useActionState(studentRespondAction, null);
  const [open, setOpen] = useState(false);
  if (state?.ok) return <FormAlert state={state} />;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-rose-50 px-4 text-sm font-semibold text-rose-600 ring-1 ring-rose-100 transition active:scale-95">
        <X className="size-4" /> Cancel complaint
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Cancel this complaint?" description="Use this if the problem got sorted or you raised it by mistake.">
        <form action={action} className="space-y-4">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="action" value="cancel" />
          <FormAlert state={state} />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setOpen(false)} className="h-11 rounded-xl bg-canvas text-sm font-semibold text-body ring-1 ring-line">
              Keep it
            </button>
            <SubmitButton variant="danger" className="h-11" pendingText="Cancelling…">
              Cancel complaint
            </SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}
