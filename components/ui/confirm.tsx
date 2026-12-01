"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Trash2 } from "lucide-react";
import { Button } from "./button";
import { SubmitButton } from "./submit-button";

type Tone = "danger" | "warning";

type Common = {
  /** Heading of the popup, e.g. "Delete this purchase?" */
  title: string;
  /** What will happen, in one or two short sentences. */
  message?: React.ReactNode;
  /** Text of the confirm button. Defaults to "Delete". */
  confirmLabel?: string;
  /** Text of the cancel button. Defaults to "Cancel". */
  cancelLabel?: string;
  tone?: Tone;
  /** Classes for the trigger button. */
  className?: string;
  disabled?: boolean;
  /** Tooltip / accessible name for icon-only triggers. */
  label?: string;
  children: React.ReactNode;
};

type WithAction = Common & {
  /** Server action (or useActionState dispatcher) run when confirmed. */
  action: (form: FormData) => void | Promise<void>;
  /** Hidden fields sent with the action. */
  fields?: Record<string, string | number>;
  onConfirm?: never;
};

type WithCallback = Common & {
  /** Client-side callback run when confirmed (e.g. removing an unsaved line). */
  onConfirm: () => void;
  action?: never;
  fields?: never;
};

/**
 * A button that asks "Are you sure?" in a popup before it deletes or removes anything.
 * The popup is rendered on <body> so it can be used inside other forms, and it keeps the portal's theme.
 */
export function ConfirmButton(props: WithAction | WithCallback) {
  const { title, message, confirmLabel = "Delete", cancelLabel = "Cancel", tone = "danger", className, disabled, label, children } = props;
  const [open, setOpen] = useState(false);
  const [portal, setPortal] = useState<string | null>(null);
  const [density, setDensity] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  function show() {
    setPortal(trigger.current?.closest("[data-portal]")?.getAttribute("data-portal") ?? null);
    setDensity(trigger.current?.closest("[data-density]")?.getAttribute("data-density") ?? null);
    setOpen(true);
  }

  return (
    <>
      <button ref={trigger} type="button" onClick={show} disabled={disabled} className={className} title={label} aria-label={label}>
        {children}
      </button>
      {open && (
        <ConfirmDialog
          portal={portal}
          density={density}
          tone={tone}
          title={title}
          message={message}
          onClose={() => setOpen(false)}
        >
          {"action" in props && props.action ? (
            <form
              action={async (fd) => {
                await props.action!(fd);
                setOpen(false);
              }}
              className="contents"
            >
              {Object.entries(props.fields ?? {}).map(([k, v]) => (
                <input key={k} type="hidden" name={k} value={v} />
              ))}
              <Button type="button" variant="secondary" onClick={() => setOpen(false)} autoFocus>
                {cancelLabel}
              </Button>
              <SubmitButton variant={tone === "danger" ? "danger" : "dark"} pendingText="Please wait…">
                {confirmLabel}
              </SubmitButton>
            </form>
          ) : (
            <>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)} autoFocus>
                {cancelLabel}
              </Button>
              <Button
                type="button"
                variant={tone === "danger" ? "danger" : "dark"}
                onClick={() => {
                  props.onConfirm?.();
                  setOpen(false);
                }}
              >
                {confirmLabel}
              </Button>
            </>
          )}
        </ConfirmDialog>
      )}
    </>
  );
}

function ConfirmDialog({
  portal,
  density,
  tone,
  title,
  message,
  onClose,
  children,
}: {
  portal: string | null;
  /** "compact" when opened from a compact portal (the popup lives on <body>, outside the page) */
  density: string | null;
  tone: Tone;
  title: string;
  message?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const Icon = tone === "danger" ? Trash2 : AlertTriangle;

  return createPortal(
    <dialog
      ref={ref}
      data-portal={portal ?? undefined}
      data-density={density ?? undefined}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl border border-line bg-white p-0 text-body shadow-pop backdrop:bg-ink-950/55 backdrop:backdrop-blur-sm open:animate-fade-up"
    >
      <div className="flex gap-4 px-6 pb-2 pt-6">
        <span
          className={
            tone === "danger"
              ? "grid size-12 shrink-0 place-items-center rounded-2xl bg-rose-50 text-rose-600 ring-8 ring-rose-50/50"
              : "grid size-12 shrink-0 place-items-center rounded-2xl bg-amber-50 text-amber-600 ring-8 ring-amber-50/50"
          }
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 pt-1">
          <h2 className="font-display text-lg font-semibold leading-snug text-ink-900">{title}</h2>
          {message && <div className="mt-1.5 text-sm leading-relaxed text-muted">{message}</div>}
        </div>
      </div>
      <div className="mt-4 flex flex-col-reverse gap-2 border-t border-line bg-canvas/60 px-6 py-4 sm:flex-row sm:justify-end">{children}</div>
    </dialog>,
    document.body
  );
}
