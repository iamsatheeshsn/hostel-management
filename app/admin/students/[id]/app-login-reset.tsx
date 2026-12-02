"use client";

import { useActionState, useState } from "react";
import { KeyRound } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { PasswordReveal } from "@/app/admin/users/user-forms";
import { resetAppPasswordAction } from "../actions";

/** "Reset password" for a student's or parent's app login: shows a one-time temporary password. */
export function AppLoginResetButton({ studentId, userId, name, app }: { studentId: number; userId: number; name: string; app: "student" | "parent" }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setKey((k) => k + 1);
          setOpen(true);
        }}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-brand-700 ring-1 ring-brand-200 transition hover:bg-brand-50"
      >
        <KeyRound className="size-3.5" /> Reset password
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Reset password" description={`A new temporary password for ${name}'s ${app === "student" ? "Student App" : "Parent App"} login.`}>
        <ResetForm key={key} studentId={studentId} userId={userId} app={app} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function ResetForm({ studentId, userId, app, onDone }: { studentId: number; userId: number; app: "student" | "parent"; onDone: () => void }) {
  const [state, action] = useActionState(resetAppPasswordAction, null);
  if (state?.password)
    return (
      <div className="space-y-4">
        <PasswordReveal state={state} />
        <div className="rounded-2xl bg-canvas px-4 py-3 text-sm ring-1 ring-line">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">How they sign in</p>
          <p className="mt-1 text-body">
            Open <b>/login/{app}</b> and sign in with <b className="break-all">{state.login || "their email or mobile"}</b> and this password. They then choose their own password.
          </p>
        </div>
        <Button className="w-full" onClick={onDone}>
          Done
        </Button>
      </div>
    );
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="student_id" value={studentId} />
      <input type="hidden" name="user_id" value={userId} />
      <FormAlert state={state} />
      <p className="text-sm text-muted">Their current password stops working immediately. At the next sign-in they will be asked to choose their own password.</p>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pendingText="Resetting…">Reset password</SubmitButton>
      </div>
    </form>
  );
}
