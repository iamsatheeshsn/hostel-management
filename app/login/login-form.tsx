"use client";

import { useActionState, useState } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { loginAction } from "./actions";
import { Recaptcha } from "@/components/recaptcha";

export function LoginForm({ next, portal, hint, captchaKey }: { next?: string; portal: string; hint: string; captchaKey?: string | null }) {
  const [state, action] = useActionState(loginAction, null);
  const [show, setShow] = useState(false);
  // Kept in state so a failed sign-in doesn't empty the field
  const [identifier, setIdentifier] = useState("");
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={next ?? ""} />
      <input type="hidden" name="portal" value={portal} />
      <FormAlert state={state} />
      <Field label="Email or mobile number" htmlFor="identifier">
        <Input id="identifier" name="identifier" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" placeholder={hint} required autoFocus className="h-12" />
      </Field>
      <Field label="Password" htmlFor="password">
        <div className="relative">
          <Input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required className="h-12 pr-11" />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-body"
            aria-label={show ? "Hide password" : "Show password"}
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </Field>
      {captchaKey && <Recaptcha siteKey={captchaKey} resetKey={state} />}
      <SubmitButton size="lg" className="h-12 w-full bg-gradient-to-r from-brand-600 to-brand-700 shadow-lg shadow-brand-600/25" pendingText="Signing in…">
        Sign in <ArrowRight className="size-4" />
      </SubmitButton>
    </form>
  );
}
