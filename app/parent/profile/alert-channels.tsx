"use client";

import { useActionState, useState } from "react";
import { Check, Loader2, Mail, MessageCircle, ShieldAlert, Smartphone } from "lucide-react";
import { useFormStatus } from "react-dom";
import { cn } from "@/lib/utils";
import { saveAlertChannelsAction } from "./actions";

type Channels = "both" | "whatsapp" | "email";

/** PP-09: choose WhatsApp, email or both. Saves as soon as an option is tapped. */
export function AlertChannels({ value, whatsapp, email }: { value: Channels; whatsapp: string | null; email: string | null }) {
  const [state, action] = useActionState(saveAlertChannelsAction, null);
  const [picked, setPicked] = useState<Channels>(value);
  const options: { key: Channels; label: string; sub: string; icons: React.ComponentType<{ className?: string }>[]; disabled: boolean }[] = [
    { key: "both", label: "WhatsApp and email", sub: "Recommended", icons: [MessageCircle, Mail], disabled: !whatsapp || !email },
    { key: "whatsapp", label: "WhatsApp only", sub: whatsapp ?? "No number on file", icons: [MessageCircle], disabled: !whatsapp },
    { key: "email", label: "Email only", sub: email ?? "No email on file", icons: [Mail], disabled: !email },
  ];
  return (
    <form action={action} className="space-y-2">
      <div className="space-y-2" role="radiogroup" aria-label="How you get alerts">
        {options.map((o) => {
          const on = picked === o.key;
          return (
            <label
              key={o.key}
              className={cn(
                "relative flex cursor-pointer items-center gap-3 rounded-[18px] px-3.5 py-3 ring-1 transition active:scale-[0.99]",
                on ? "bg-brand-50 ring-2 ring-brand-500" : "bg-canvas ring-line/70",
                o.disabled && "cursor-not-allowed opacity-50"
              )}
            >
              <input
                type="radio"
                name="alert_channels"
                value={o.key}
                checked={on}
                disabled={o.disabled}
                onChange={(e) => {
                  setPicked(o.key);
                  e.currentTarget.form?.requestSubmit();
                }}
                className="sr-only"
              />
              <span className="flex shrink-0 -space-x-1.5">
                {o.icons.map((I, i) => (
                  <span key={i} className={cn("grid size-8 place-items-center rounded-full text-white ring-2 ring-white", I === Mail ? "bg-gradient-to-br from-sky-400 to-blue-600" : "bg-gradient-to-br from-emerald-400 to-teal-600")}>
                    <I className="size-4" />
                  </span>
                ))}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold text-body">{o.label}</span>
                <span className="block truncate text-[11.5px] text-muted">{o.sub}</span>
              </span>
              <span className={cn("grid size-5 shrink-0 place-items-center rounded-full", on ? "bg-brand-600 text-white" : "ring-2 ring-line")}>{on && <Check className="size-3" strokeWidth={3.5} />}</span>
            </label>
          );
        })}
      </div>
      <Status ok={state?.ok} message={state?.message} />
      <p className="flex items-start gap-2 px-1 pt-1 text-[11.5px] leading-snug text-muted">
        <Smartphone className="mt-px size-3.5 shrink-0 text-brand-600" /> Every alert also appears here in the app.
      </p>
      <p className="flex items-start gap-2 px-1 text-[11.5px] leading-snug text-muted">
        <ShieldAlert className="mt-px size-3.5 shrink-0 text-rose-500" /> Safety alerts (late back from leave, not in the hostel at the night round) always come by both WhatsApp and email.
      </p>
    </form>
  );
}

function Status({ ok, message }: { ok?: boolean; message?: string }) {
  const { pending } = useFormStatus();
  if (pending)
    return (
      <p className="flex items-center gap-1.5 px-1 text-[12px] font-semibold text-muted">
        <Loader2 className="size-3.5 animate-spin" /> Saving…
      </p>
    );
  if (!message) return null;
  return <p className={cn("flex items-center gap-1.5 px-1 text-[12px] font-semibold", ok ? "text-emerald-700" : "text-rose-600")}>{ok && <Check className="size-3.5" strokeWidth={3} />} {message}</p>;
}
