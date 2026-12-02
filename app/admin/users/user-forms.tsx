"use client";

import { useActionState, useState } from "react";
import { Check, Copy, KeyRound, UserPlus } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { PhotoPicker } from "@/components/photo-field";
import { createStaffAction, resetPasswordAction, type PasswordState } from "./actions";
import { PORTAL_LABEL, PORTALS } from "@/lib/rbac-catalog";
import type { RoleInfo } from "./role-ui";

export function PasswordReveal({ state }: { state: PasswordState }) {
  const [copied, setCopied] = useState(false);
  if (!state?.password) return null;
  return (
    <div className="space-y-3">
      <FormAlert state={state} />
      <div className="rounded-2xl border border-dashed border-brand-300 bg-brand-50/60 p-4 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">Temporary password</p>
        <p className="num mt-1 select-all text-2xl font-semibold tracking-wider text-ink-900">{state.password}</p>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(state.password!);
            setCopied(true);
          }}
          className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700"
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="text-xs text-muted">Share it privately. It is shown only once, and they will be asked to change it.</p>
    </div>
  );
}

export function NewStaffButton({ roles, canGiveAdmin }: { roles: RoleInfo[]; canGiveAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <>
      <Button
        onClick={() => {
          setKey((k) => k + 1);
          setOpen(true);
        }}
      >
        <UserPlus className="size-4" /> Add staff
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Add staff account" description="The role decides where they sign in and what they can see and do.">
        <NewStaffForm key={key} roles={roles} canGiveAdmin={canGiveAdmin} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function NewStaffForm({ roles, canGiveAdmin, onDone }: { roles: RoleInfo[]; canGiveAdmin: boolean; onDone: () => void }) {
  const [state, action] = useActionState(createStaffAction, null);
  const e = state?.errors ?? {};
  if (state?.password)
    return (
      <div className="space-y-4">
        <PasswordReveal state={state} />
        <Button className="w-full" onClick={onDone}>
          Done
        </Button>
      </div>
    );
  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />
      <Field label="Full name" htmlFor="s-name" required error={e.name}>
        <Input id="s-name" name="name" invalid={!!e.name} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email" htmlFor="s-email" required error={e.email}>
          <Input id="s-email" name="email" type="email" invalid={!!e.email} />
        </Field>
        <Field label="Mobile" htmlFor="s-mobile" error={e.mobile}>
          <Input id="s-mobile" name="mobile" inputMode="tel" invalid={!!e.mobile} />
        </Field>
      </div>
      <Field label="Photo" hint="Optional. You can also add it later with the Photo button.">
        <PhotoPicker currentUrl={null} name="" inputLabel="Staff photo" size="md" />
      </Field>
      <Field label="Role" htmlFor="s-role" required error={e.role_id} hint="Set up roles and their permissions on the Roles & permissions tab.">
        <Select id="s-role" name="role_id" defaultValue={state?.values?.role_id ?? String(roles.find((r) => r.system_key === "warden")?.id ?? "")}>
          {PORTALS.map((p) => {
            const list = roles.filter((r) => r.portal === p && (canGiveAdmin || r.system_key !== "admin"));
            return list.length ? (
              <optgroup key={p} label={PORTAL_LABEL[p]}>
                {list.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </optgroup>
            ) : null;
          })}
        </Select>
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pendingText="Creating…">Create account</SubmitButton>
      </div>
    </form>
  );
}

export function ResetPasswordButton({ id, name }: { id: number; name: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(resetPasswordAction, null);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <KeyRound className="size-3.5" /> Reset password
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Reset password" description={`Create a new temporary password for ${name}.`}>
        {state?.password ? (
          <div className="space-y-4">
            <PasswordReveal state={state} />
            <Button className="w-full" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        ) : (
          <form action={action} className="space-y-4">
            <input type="hidden" name="id" value={id} />
            <FormAlert state={state} />
            <p className="text-sm text-muted">Their current password stops working immediately.</p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <SubmitButton pendingText="Resetting…">Reset password</SubmitButton>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
