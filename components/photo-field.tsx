"use client";

import { shrinkImage } from "@/lib/shrink-image";
import { useEffect, useRef, useState } from "react";
import { Camera, ImageUp, RotateCcw, Trash2 } from "lucide-react";
import { ErrorText } from "@/components/ui/form";
import { cn, initials } from "@/lib/utils";

/**
 * Photo picker with preview, Change, Undo and Remove. Posts the file as `photo`, and `remove_photo=1`
 * when the current photo should be removed.
 */
export function PhotoPicker({
  currentUrl,
  name,
  help,
  inputLabel = "Photo",
  error,
  size = "lg",
}: {
  /** The photo saved now, if any. */
  currentUrl: string | null;
  /** Person's name, for the initials when there is no photo. */
  name: string;
  help?: React.ReactNode;
  inputLabel?: string;
  error?: string;
  size?: "md" | "lg";
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [remove, setRemove] = useState(false);
  const current = currentUrl && !remove ? currentUrl : null;
  const shown = preview ?? current;

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const pick = async (picked: File | undefined) => {
    // Shrink big phone photos before upload, and put the smaller file back in the input
    const f = picked ? await shrinkImage(picked) : undefined;
    if (f && f !== picked && input.current) {
      const dt = new DataTransfer();
      dt.items.add(f);
      input.current.files = dt.files;
    }
    if (preview) URL.revokeObjectURL(preview);
    setPreview(f ? URL.createObjectURL(f) : null);
    if (f) setRemove(false);
  };

  return (
    <div className="flex flex-col gap-5 sm:col-span-2 sm:flex-row sm:items-center">
      <div className={cn(size === "lg" ? "relative grid size-36 shrink-0" : "relative grid size-24 shrink-0", "place-items-center overflow-hidden rounded-[28px] ring-4 ring-white shadow-lg", shown ? "bg-canvas" : "bg-gradient-to-br from-brand-400 to-brand-700")}>
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt={inputLabel} className="size-full object-cover" />
        ) : (
          <span className="text-4xl font-bold text-white">{name ? initials(name) : <Camera className="size-10" />}</span>
        )}
      </div>
      <div className="min-w-0 space-y-3">
        {help && <p className="text-sm text-body">{help}</p>}
        <p className="text-xs text-muted">JPG, PNG or WebP, up to 5 MB.</p>
        <input
          ref={input}
          type="file"
          name="photo"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label={inputLabel}
          onChange={(e) => pick(e.target.files?.[0])}
        />
        {remove && <input type="hidden" name="remove_photo" value="1" />}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-md shadow-brand-600/25 transition hover:bg-brand-700"
          >
            <ImageUp className="size-4" /> {shown ? "Change photo" : "Upload photo"}
          </button>
          {preview && (
            <button
              type="button"
              onClick={() => {
                if (input.current) input.current.value = "";
                pick(undefined);
              }}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-line-strong bg-white px-4 text-sm font-semibold text-body"
            >
              <RotateCcw className="size-4" /> Undo
            </button>
          )}
          {!preview && current && (
            <button type="button" onClick={() => setRemove(true)} className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-rose-600 hover:bg-rose-50">
              <Trash2 className="size-4" /> Remove photo
            </button>
          )}
          {remove && (
            <button type="button" onClick={() => setRemove(false)} className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-canvas">
              <RotateCcw className="size-4" /> Keep the photo
            </button>
          )}
        </div>
        {remove && <p className="text-xs font-medium text-rose-600">The photo will be removed when you save.</p>}
        {error && <ErrorText>{error}</ErrorText>}
      </div>
    </div>
  );
}
