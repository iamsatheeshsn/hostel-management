"use client";

import { useActionState } from "react";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { changePasswordAction } from "@/app/login/actions";

export function PasswordForm() {
  const [state, action] = useActionState(changePasswordAction, null);
  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />
      <Field label="Current password" htmlFor="current" error={state?.errors?.current}>
        <Input id="current" name="current" type="password" autoComplete="current-password" invalid={!!state?.errors?.current} />
      </Field>
      <Field label="New password" htmlFor="new" error={state?.errors?.new}>
        <Input id="new" name="new" type="password" autoComplete="new-password" invalid={!!state?.errors?.new} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm" error={state?.errors?.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" invalid={!!state?.errors?.confirm} />
      </Field>
      <SubmitButton pendingText="Saving…">Update password</SubmitButton>
    </form>
  );
}
