"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Ban, CheckCircle2, CircleCheck, Eye, Hammer, Hourglass, MessageSquareText, NotebookPen, Send } from "lucide-react";
import type { ComplaintStatus } from "@/lib/complaints";
import { complaintCommentAction, complaintStatusAction, forwardComplaintAction, resolveComplaintAction } from "@/app/complaint-actions";
import { Field, FormAlert, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Dialog } from "@/components/ui/dialog";
import { buttonClass } from "@/components/ui/button";
import { PhotoPicker } from "./photo-picker";
import { cn } from "@/lib/utils";
import type { FormState } from "@/lib/utils";

export type Tech = { id: number; name: string; trade: string; tradeLabel: string; phone: string | null; email: string };

/** Closes a dialog shortly after its form succeeds (the page re-renders with the new status). */
function useCloseOnOk(state: FormState, close: () => void) {
  const ref = useRef(close);
  ref.current = close;
  useEffect(() => {
    if (state?.ok) {
      const t = setTimeout(() => ref.current(), 900);
      return () => clearTimeout(t);
    }
  }, [state]);
}

function Step({ to, id, label, icon: Icon, primary, notePlaceholder }: { to: "in_review" | "in_progress"; id: number; label: string; icon: React.ComponentType<{ className?: string }>; primary?: boolean; notePlaceholder: string }) {
  const [state, action] = useActionState(complaintStatusAction, null);
  const [open, setOpen] = useState(false);
  useCloseOnOk(state, () => setOpen(false));
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass(primary ? "primary" : "secondary", "md", "w-full justify-start")}>
        <Icon className="size-4" /> {label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={label} description="The student gets an alert.">
        <form action={action} className="space-y-4">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="to" value={to} />
          <FormAlert state={state} />
          <Field label="Note" htmlFor={`note-${to}`} hint="Optional. The student can see it.">
            <Textarea id={`note-${to}`} name="note" maxLength={500} rows={2} placeholder={notePlaceholder} />
          </Field>
          <SubmitButton className="w-full" pendingText="Saving…">
            {label}
          </SubmitButton>
        </form>
      </Dialog>
    </>
  );
}

function Forward({ id, techs, category, current, primary }: { id: number; techs: Tech[]; category: string; current: number | null; primary?: boolean }) {
  const [state, action] = useActionState(forwardComplaintAction, null);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<string>(String(techs.find((t) => t.trade === category && t.id !== current)?.id ?? ""));
  const matching = techs.filter((t) => t.trade === category);
  const others = techs.filter((t) => t.trade !== category);
  const chosen = techs.find((t) => String(t.id) === pick);
  // Keep the dialog open when email isn't set up, so the warden can read the message about it
  useCloseOnOk(state?.ok && state.message?.startsWith("Emailed") ? state : null, () => setOpen(false));
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass(primary ? "primary" : "secondary", "md", "w-full justify-start")}>
        <Send className="size-4" /> {current ? "Forward to someone else" : "Forward to technician"}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Forward to technician" description="They get an email with the details and the student's photos.">
        <form action={action} className="space-y-4">
          <input type="hidden" name="id" value={id} />
          <FormAlert state={state} />
          {techs.length === 0 ? (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">No technicians yet. Ask the hostel office to add them under Complaints → Technicians.</p>
          ) : (
            <>
              <Field label="Technician" htmlFor="technician_id" error={state?.errors?.technician_id}>
                <Select id="technician_id" name="technician_id" value={pick} onChange={(e) => setPick(e.target.value)} invalid={!!state?.errors?.technician_id}>
                  <option value="">Choose…</option>
                  {matching.length > 0 && (
                    <optgroup label="Matches this complaint">
                      {matching.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} · {t.tradeLabel}
                          {t.id === current ? " (current)" : ""}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label={matching.length ? "Others" : "Technicians"}>
                    {others.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} · {t.tradeLabel}
                        {t.id === current ? " (current)" : ""}
                      </option>
                    ))}
                  </optgroup>
                </Select>
              </Field>
              {chosen && (
                <p className="-mt-2 text-xs text-muted">
                  Email goes to <span className="font-semibold text-body">{chosen.email}</span>
                  {chosen.phone ? ` · ${chosen.phone}` : ""}
                </p>
              )}
              <Field label="Note for the technician" htmlFor="fwd-note" hint="Optional, e.g. when to come or where to collect the key">
                <Textarea id="fwd-note" name="note" maxLength={500} rows={2} defaultValue={state?.values?.note} placeholder="e.g. Please visit before 5 PM; collect the key from the office" />
              </Field>
              {!state?.ok && (
                <SubmitButton className="w-full" pendingText="Sending email…">
                  <Send className="size-4" /> Send to technician
                </SubmitButton>
              )}
            </>
          )}
        </form>
      </Dialog>
    </>
  );
}

function Resolve({ id, primary }: { id: number; primary?: boolean }) {
  const [state, action] = useActionState(resolveComplaintAction, null);
  const [open, setOpen] = useState(false);
  useCloseOnOk(state, () => setOpen(false));
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(buttonClass(primary ? "primary" : "secondary", "md", "w-full justify-start"), primary && "bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700")}>
        <CheckCircle2 className="size-4" /> Mark as done
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Mark as done" description="Add a photo of the finished work. The student is asked to confirm it's fixed.">
        <form action={action} className="space-y-4">
          <input type="hidden" name="id" value={id} />
          <FormAlert state={state} />
          <Field label="What was done" htmlFor="done-note" error={state?.errors?.note}>
            <Textarea id="done-note" name="note" maxLength={500} rows={3} required defaultValue={state?.values?.note} placeholder="e.g. Replaced the fan capacitor and regulator" invalid={!!state?.errors?.note} />
          </Field>
          <Field label="Photos of the finished work" error={state?.errors?.photos}>
            <PhotoPicker name="photos" max={4} tone="office" label="Add photo" invalid={!!state?.errors?.photos} />
          </Field>
          <SubmitButton className="w-full" pendingText="Saving…">
            <CheckCircle2 className="size-4" /> Mark as done
          </SubmitButton>
        </form>
      </Dialog>
    </>
  );
}

function Reject({ id }: { id: number }) {
  const [state, action] = useActionState(complaintStatusAction, null);
  const [open, setOpen] = useState(false);
  useCloseOnOk(state, () => setOpen(false));
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-10 w-full items-center gap-2 rounded-xl px-4 text-sm font-semibold text-rose-600 transition hover:bg-rose-50">
        <Ban className="size-4" /> Reject
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Reject this complaint?" description="Use this for duplicates or things the hostel doesn't handle. The student sees the reason.">
        <form action={action} className="space-y-4">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="to" value="rejected" />
          <FormAlert state={state} />
          <Field label="Reason" htmlFor="reject-note" error={state?.errors?.note}>
            <Textarea id="reject-note" name="note" maxLength={500} rows={2} required placeholder="e.g. Already reported in CMP-2026-0012" invalid={!!state?.errors?.note} />
          </Field>
          <SubmitButton variant="danger" className="w-full" pendingText="Saving…">
            Reject complaint
          </SubmitButton>
        </form>
      </Dialog>
    </>
  );
}

/** The next steps the office can take, with the most likely one highlighted. */
export function OfficePanel({ id, status, techs, category, technicianId }: { id: number; status: ComplaintStatus; techs: Tech[]; category: string; technicianId: number | null }) {
  if (status === "resolved")
    return (
      <p className="flex items-start gap-2.5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-100">
        <Hourglass className="mt-0.5 size-4 shrink-0" />
        <span>Done. Waiting for the student to confirm; it closes by itself if they don&apos;t answer.</span>
      </p>
    );
  if (status === "closed" || status === "rejected" || status === "cancelled")
    return (
      <p className="flex items-start gap-2.5 rounded-xl bg-canvas px-4 py-3 text-sm text-muted ring-1 ring-line/70">
        <CircleCheck className="mt-0.5 size-4 shrink-0" />
        <span>This complaint is finished. Nothing more to do.</span>
      </p>
    );
  return (
    <div className="space-y-2">
      {status === "submitted" && <Step to="in_review" id={id} label="Mark as seen" icon={Eye} primary notePlaceholder="e.g. Will send the electrician today" />}
      <Forward id={id} techs={techs} category={category} current={technicianId} primary={status === "in_review"} />
      {status === "assigned" && <Step to="in_progress" id={id} label="Work started" icon={Hammer} primary notePlaceholder="e.g. Electrician is checking the wiring" />}
      {status !== "submitted" && <Resolve id={id} primary={status === "in_progress"} />}
      <div className="border-t border-line/80 pt-2">
        <Reject id={id} />
      </div>
    </div>
  );
}

/**
 * Admin / warden comment that doesn't change the status: a message to the student (they get an alert)
 * or a staff-only note for the office and wardens.
 */
export function CommentBox({ id }: { id: number }) {
  const [state, action] = useActionState(complaintCommentAction, null);
  const [visibility, setVisibility] = useState<"student" | "staff">("student");
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);
  return (
    <form ref={formRef} action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="visibility" value={visibility} />
      <FormAlert state={state} />
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1 ring-1 ring-line/70" role="radiogroup" aria-label="Who can see the comment">
        {(
          [
            ["student", "To the student", MessageSquareText],
            ["staff", "Staff-only note", NotebookPen],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={visibility === key}
            onClick={() => setVisibility(key)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[12.5px] font-semibold transition",
              visibility === key ? "bg-white text-ink-900 shadow-sm ring-1 ring-line" : "text-muted hover:text-body"
            )}
          >
            <Icon className="size-3.5" /> {label}
          </button>
        ))}
      </div>
      <Textarea
        name="comment"
        rows={3}
        maxLength={500}
        required
        invalid={!!state?.errors?.comment}
        placeholder={visibility === "student" ? "e.g. The plumber will come tomorrow morning." : "e.g. Spare part ordered; check again on Monday."}
      />
      {state?.errors?.comment && <p className="text-xs font-medium text-rose-600">{state.errors.comment}</p>}
      <p className="text-xs text-muted">
        {visibility === "student" ? "The student sees this on their complaint and gets an alert." : "Only the office and wardens see this. The student is not told."}
      </p>
      <SubmitButton className="w-full" pendingText="Adding…">
        {visibility === "student" ? <MessageSquareText className="size-4" /> : <NotebookPen className="size-4" />} {visibility === "student" ? "Send to student" : "Add staff note"}
      </SubmitButton>
    </form>
  );
}
