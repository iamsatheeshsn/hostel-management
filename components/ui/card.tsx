import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-[22px] border border-line/80 bg-white shadow-[0_1px_2px_rgb(16_24_40/0.04),0_10px_30px_-14px_rgb(16_24_40/0.16)]", className)}
      {...props}
    />
  );
}

/** Card heading with a soft colour wash and a small gradient marker before the title. */
export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 rounded-t-[22px] border-b border-line/80 bg-gradient-to-r from-brand-50/80 via-white to-saffron-50/50 px-5 py-4",
        className
      )}
    >
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold text-ink-900">
          <span className="h-4 w-1 shrink-0 rounded-full bg-gradient-to-b from-brand-400 to-brand-600" aria-hidden />
          {title}
        </h3>
        {description && <p className="mt-0.5 pl-3 text-[13px] text-muted">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
