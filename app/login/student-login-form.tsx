"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { ArrowRight, Eye, EyeOff, Loader2, LockKeyhole, UserRound } from "lucide-react";
import { FormAlert, NativeErrorSlot } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { loginAction } from "./actions";
import { Recaptcha } from "@/components/recaptcha";

/**
 * Sign-in form styled like a phone app: big touch targets, 16px text (no zoom on iPhone), keyboard hints.
 * Used by the student app and the parent app (which also shows the "I'm not a robot" check).
 */
export function StudentLoginForm({ next, portal = "student", captchaKey, placeholder = "College email or mobile" }: { next?: string; portal?: "student" | "parent"; captchaKey?: string | null; placeholder?: string }) {
  const [state, action] = useActionState(loginAction, null);
  const [show, setShow] = useState(false);
  // Kept in state so a failed sign-in doesn't empty the field
  const [identifier, setIdentifier] = useState("");
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <input type="hidden" name="portal" value={portal} />

      <FormAlert state={state} />

      <AppField icon={UserRound} label="Email or mobile number">
        <input
          name="identifier"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          type="text"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          placeholder={placeholder}
          required
          className={input}
        />
      </AppField>

      <AppField icon={LockKeyhole} label="Password">
        <input
          name="password"
          type={show ? "text" : "password"}
          autoComplete="current-password"
          enterKeyHint="go"
          placeholder="Password"
          required
          className={cn(input, "pr-14")}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute inset-y-0 right-0 grid w-14 place-items-center text-muted active:text-body"
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
        </button>
      </AppField>

      {captchaKey && <Recaptcha siteKey={captchaKey} resetKey={state} />}
      <SignInButton />
    </form>
  );
}

const input =
  "h-14 w-full rounded-2xl border border-line-strong bg-canvas/60 pl-12 pr-4 text-base text-body placeholder:text-ink-300 transition focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100";

function AppField({ icon: Icon, label, children }: { icon: React.ComponentType<{ className?: string }>; label: string; children: React.ReactNode }) {
  return (
    <div data-field="" className="space-y-1.5">
      <label className="block">
        <span className="sr-only">{label}</span>
        <span className="relative block">
          <Icon className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-400" />
          {children}
        </span>
      </label>
      <NativeErrorSlot />
    </div>
  );
}

function SignInButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="mt-2 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-brand-500 to-brand-700 text-base font-bold text-white shadow-lg shadow-brand-600/30 transition active:scale-[0.98] disabled:opacity-70"
    >
      {pending ? (
        <>
          <Loader2 className="size-5 animate-spin" /> Signing in…
        </>
      ) : (
        <>
          Sign in <ArrowRight className="size-5" />
        </>
      )}
    </button>
  );
}
