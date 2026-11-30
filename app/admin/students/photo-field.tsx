"use client";

import { studentPhotoUrl } from "@/components/student-photo";
import { PhotoPicker } from "@/components/photo-field";

/** Photo picker for the student form: preview, replace and remove. */
export function PhotoField({ id, name, v, error }: { id?: number; name: string; v?: string | number | null; error?: string }) {
  return (
    <PhotoPicker
      currentUrl={id && v ? studentPhotoUrl(id, v) : null}
      name={name}
      inputLabel="Student photo"
      error={error}
      help={<>A clear, front-facing photo. It is shown at the canteen counter when the student&apos;s meal QR is scanned, so staff can check it&apos;s really them.</>}
    />
  );
}
