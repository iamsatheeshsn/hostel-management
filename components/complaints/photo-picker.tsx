"use client";

import { shrinkAll } from "@/lib/shrink-image";
import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Picks up to `max` photos (camera on phones) with thumbnails and a remove button on each.
 * The chosen files are kept in a real file input named `name`, so the form posts them as usual.
 */
export function PhotoPicker({
  name,
  max = 3,
  label = "Add photo",
  tone = "student",
  invalid,
}: {
  name: string;
  max?: number;
  label?: string;
  tone?: "student" | "office";
  invalid?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [urls, setUrls] = useState<string[]>([]);

  const current = useRef<File[]>([]);
  const sync = () => {
    if (!input.current) return;
    const dt = new DataTransfer();
    current.current.forEach((f) => dt.items.add(f));
    input.current.files = dt.files;
  };

  useEffect(() => {
    current.current = files;
    const u = files.map((f) => URL.createObjectURL(f));
    setUrls(u);
    sync();
    return () => u.forEach((x) => URL.revokeObjectURL(x));
  }, [files]);

  // React resets the form after each submit; put the chosen photos back so a retry still sends them.
  // (Forms remount the picker with a new key when they want it emptied.)
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const onReset = () => setTimeout(sync, 0);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  async function add(list: FileList | null) {
    if (!list) return;
    const picked = await shrinkAll([...list].filter((f) => f.type.startsWith("image/")));
    setFiles((cur) => [...cur, ...picked].slice(0, max));
  }

  const tile = tone === "student" ? "rounded-[18px]" : "rounded-xl";
  return (
    <div>
      <div className="flex flex-wrap gap-2.5">
        {urls.map((u, i) => (
          <div key={u} className={cn("relative size-24 overflow-hidden bg-canvas ring-1 ring-line", tile)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u} alt={`Photo ${i + 1}`} className="size-full object-cover" />
            <button
              type="button"
              onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}
              className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-ink-950/75 text-white backdrop-blur"
              aria-label={`Remove photo ${i + 1}`}
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {files.length < max && (
          <label
            className={cn(
              "flex size-24 cursor-pointer flex-col items-center justify-center gap-1 border-2 border-dashed px-1 text-center text-[11px] font-semibold transition active:scale-95",
              tile,
              invalid
                ? "border-rose-300 bg-rose-50 text-rose-600"
                : tone === "student"
                  ? "border-brand-200 bg-brand-50/60 text-brand-700"
                  : "border-line-strong bg-canvas text-muted hover:border-brand-400 hover:text-brand-700"
            )}
          >
            {files.length === 0 ? <Camera className="size-6" /> : <ImagePlus className="size-6" />}
            {files.length === 0 ? label : "Add more"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              onChange={(e) => {
                add(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      <input ref={input} type="file" name={name} multiple className="hidden" tabIndex={-1} aria-hidden />
      <p className="mt-1.5 text-xs text-muted">
        Up to {max} photos · JPG, PNG or WebP · 5 MB each{files.length ? ` · ${files.length} added` : ""}
      </p>
    </div>
  );
}
