import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export { FormAlert } from "./form-alert";

const control =
  "w-full rounded-xl border border-line-strong bg-white px-3.5 text-sm text-body placeholder:text-ink-300 transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 disabled:bg-canvas";

/**
 * A labelled form field. When `error` is set the label, the control and the message turn red.
 * It also has an empty slot that the browser-check helper (FormValidation) fills when a required
 * field is left empty or a value is in the wrong format, so those look the same as server errors.
 */
export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div data-field="" data-invalid={error ? "true" : undefined} className={cn("group/field space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-[13px] font-semibold text-body transition-colors group-data-[invalid=true]/field:text-rose-700 group-data-[native-invalid=true]/field:text-rose-700">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </label>
      {children}
      {error ? <ErrorText className="field-error-server">{error}</ErrorText> : hint ? <p className="field-hint text-xs text-muted">{hint}</p> : null}
      <NativeErrorSlot />
    </div>
  );
}

/** Empty message line filled in by FormValidation; React never puts children in the text span. */
export function NativeErrorSlot() {
  return (
    <p data-native-error="" hidden role="alert" className="field-error flex items-start gap-1.5 text-[12.5px] font-medium leading-snug text-rose-600">
      <AlertCircle className="mt-[1px] size-3.5 shrink-0" aria-hidden />
      <span data-native-error-text="" />
    </p>
  );
}

/** A red error line with an icon, for messages under a field or next to a small form. */
export function ErrorText({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p role="alert" className={cn("field-error flex items-start gap-1.5 text-[12.5px] font-medium leading-snug text-rose-600", className)}>
      <AlertCircle className="mt-[1px] size-3.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

/** A small green confirmation line, the friendly twin of ErrorText. */
export function SuccessText({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p role="status" className={cn("field-error flex items-start gap-1.5 text-[12.5px] font-medium leading-snug text-brand-700", className)}>
      <CheckCircle2 className="mt-[1px] size-3.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

/** ErrorText or SuccessText depending on a form result. */
export function ResultText({ state, className }: { state: { ok?: boolean; message?: string } | null | undefined; className?: string }) {
  if (!state?.message) return null;
  return state.ok ? <SuccessText className={className}>{state.message}</SuccessText> : <ErrorText className={className}>{state.message}</ErrorText>;
}

export function Input({ className, invalid, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input aria-invalid={invalid || undefined} className={cn(control, "h-11", className)} {...props} />;
}

export function Select({ className, invalid, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return <select aria-invalid={invalid || undefined} className={cn(control, "h-11 pr-8", className)} {...props} />;
}

export function Textarea({ className, invalid, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea aria-invalid={invalid || undefined} className={cn(control, "min-h-20 py-2.5", className)} {...props} />;
}
