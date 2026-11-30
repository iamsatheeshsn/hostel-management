import { cn } from "@/lib/utils";

export type ComplaintFile = { id: number; kind: "report" | "completion"; original_name: string | null };

/** A row of complaint photos; each opens full size in a new tab. */
export function PhotoStrip({ files, size = "md", className }: { files: ComplaintFile[]; size?: "sm" | "md" | "lg"; className?: string }) {
  if (!files.length) return null;
  const s = size === "sm" ? "size-16" : size === "lg" ? "size-36" : "size-24";
  return (
    <div className={cn("flex flex-wrap gap-2.5", className)}>
      {files.map((f, i) => (
        <a key={f.id} href={`/api/files/complaint/${f.id}`} target="_blank" rel="noreferrer" className={cn("group relative overflow-hidden rounded-2xl bg-canvas ring-1 ring-line", s)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/files/complaint/${f.id}`} alt={f.original_name ?? `Photo ${i + 1}`} loading="lazy" className="size-full object-cover transition group-hover:scale-105" />
        </a>
      ))}
    </div>
  );
}
