"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Camera, Save } from "lucide-react";
import { setUserPhotoAction, updateMyPhotoAction } from "@/app/photo-actions";
import { PhotoPicker } from "@/components/photo-field";
import { userPhotoUrl } from "@/components/student-photo";
import { FormAlert } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** "Your photo" on the account page: pick, preview and save your own photo. */
export function MyPhotoForm({ userId, name, v, help }: { userId: number; name: string; v: number | null; help: React.ReactNode }) {
  const [state, action] = useActionState(updateMyPhotoAction, null);
  // Remount the picker after a save so it shows the stored photo instead of the preview
  const [key, setKey] = useState(0);
  useEffect(() => {
    if (state?.ok) setKey((k) => k + 1);
  }, [state]);
  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />
      <PhotoPicker key={key} currentUrl={v ? userPhotoUrl(userId, v) : null} name={name} inputLabel="Your photo" help={help} error={state?.errors?.photo} />
      <SubmitButton pendingText="Saving…">
        <Save className="size-4" /> Save photo
      </SubmitButton>
    </form>
  );
}

/** For the hostel office: a camera button that opens a dialog to set someone's photo (staff or parent). */
export function UserPhotoButton({ userId, name, v, label = "Photo", className }: { userId: number; name: string; v: number | null; label?: string; className?: string }) {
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
        className={cn("inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-muted transition hover:bg-canvas hover:text-brand-700", className)}
        aria-label={`Change photo of ${name}`}
      >
        <Camera className="size-3.5" /> {label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Photo of ${name}`} description="A clear, front-facing photo helps students and staff recognise them.">
        <PhotoForm key={key} userId={userId} name={name} v={v} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function PhotoForm({ userId, name, v, onDone }: { userId: number; name: string; v: number | null; onDone: () => void }) {
  const [state, action] = useActionState(setUserPhotoAction, null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (state?.ok) {
      const t = setTimeout(() => done.current(), 700);
      return () => clearTimeout(t);
    }
  }, [state]);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="user_id" value={userId} />
      <FormAlert state={state} />
      <PhotoPicker currentUrl={v ? userPhotoUrl(userId, v) : null} name={name} inputLabel={`Photo of ${name}`} size="md" error={state?.errors?.photo} />
      <SubmitButton className="w-full" pendingText="Saving…">
        <Save className="size-4" /> Save photo
      </SubmitButton>
    </form>
  );
}
