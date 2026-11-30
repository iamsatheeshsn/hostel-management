import { cn, initials } from "@/lib/utils";

/** Web address of a student's photo; `v` changes whenever the photo changes, so browsers refetch it. */
export const studentPhotoUrl = (id: number, v: number | string) => `/api/files/student-photo/${id}?v=${v}`;

/** Web address of an account's photo (staff, parents…); `v` changes whenever the photo changes. */
export const userPhotoUrl = (id: number, v: number | string) => `/api/files/user-photo/${id}?v=${v}`;

const SIZES = { xs: "size-7 text-[10px]", sm: "size-9 text-xs", md: "size-11 text-sm", lg: "size-14 text-base", xl: "size-20 text-2xl", "2xl": "size-28 text-3xl", hero: "size-40 text-5xl" } as const;
export type PhotoSize = keyof typeof SIZES;

const TONES = [
  "from-brand-400 to-brand-600",
  "from-amber-300 to-orange-500",
  "from-sky-400 to-blue-600",
  "from-violet-400 to-fuchsia-600",
  "from-rose-400 to-pink-600",
  "from-teal-400 to-emerald-600",
];

/** A photo, or the person's initials on a colour when there is no photo. */
export function PhotoAvatar({ src, name, size = "md", square, className }: { src: string | null; name: string; size?: PhotoSize; square?: boolean; className?: string }) {
  const shape = square ? "rounded-[22%]" : "rounded-full";
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={name} loading="lazy" className={cn("shrink-0 bg-canvas object-cover", shape, SIZES[size], className)} />
    );
  }
  const tone = TONES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center bg-gradient-to-br font-bold text-white", tone, shape, SIZES[size], className)} aria-label={name}>
      {initials(name)}
    </span>
  );
}

/** The student's photo, or their initials on a colour when there is no photo yet. */
export function StudentPhoto({
  id,
  name,
  v,
  size = "md",
  square,
  className,
}: {
  id: number;
  name: string;
  /** Photo version (null when the student has no photo). */
  v: number | string | null | undefined;
  size?: PhotoSize;
  /** Rounded square instead of a circle. */
  square?: boolean;
  className?: string;
}) {
  return <PhotoAvatar src={v ? studentPhotoUrl(id, v) : null} name={name} size={size} square={square} className={className} />;
}

/** An account's photo (by user id), or their initials. For students this shows their student photo. */
export function UserPhoto({
  id,
  name,
  v,
  size = "md",
  square,
  className,
}: {
  id: number;
  name: string;
  /** Photo version (null when there is no photo). */
  v: number | string | null | undefined;
  size?: PhotoSize;
  square?: boolean;
  className?: string;
}) {
  return <PhotoAvatar src={v ? userPhotoUrl(id, v) : null} name={name} size={size} square={square} className={className} />;
}
