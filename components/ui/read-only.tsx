import { Lock } from "lucide-react";

/**
 * Shows a form as view-only when the person's role can't change it: every field and button inside is
 * disabled (a disabled <fieldset>), with a short note saying why. The server checks again on save.
 */
export function ReadOnly({ when, note = "View only. Your role can't change this.", children }: { when: boolean; note?: string; children: React.ReactNode }) {
  if (!when) return <>{children}</>;
  return (
    <div>
      <p className="mb-3 flex items-center gap-1.5 rounded-xl bg-canvas px-3 py-2 text-xs font-medium text-muted">
        <Lock className="size-3.5 shrink-0" /> {note}
      </p>
      <fieldset disabled className="min-w-0 opacity-75">
        {children}
      </fieldset>
    </div>
  );
}
