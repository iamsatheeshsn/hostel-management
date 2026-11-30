import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type Params = Record<string, string | string[] | undefined>;

/** Page numbers to show: always the first and last, two either side of the current page, gaps as "…". */
function pageList(page: number, pages: number): (number | "gap")[] {
  const keep = new Set([1, pages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((n) => keep.add(n));
  if (page >= pages - 2) [pages - 1, pages - 2, pages - 3].forEach((n) => keep.add(n));
  const list = [...keep].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  list.forEach((n, i) => {
    if (i && n - list[i - 1] > 1) out.push("gap");
    out.push(n);
  });
  return out;
}

/**
 * Footer for a paged list: "Showing 16–30 of 135 students" and page links.
 * Keeps every other search param (tab, search, filters) when moving between pages.
 */
export function Pagination({
  page,
  pages,
  total,
  perPage,
  path,
  params = {},
  pageKey = "page",
  noun = ["item", "items"],
  className,
}: {
  page: number;
  pages: number;
  total: number;
  perPage: number;
  /** Path of the page the list is on, e.g. "/admin/students". */
  path: string;
  /** The page's current search params, so filters survive paging. */
  params?: Params;
  /** Search param holding the page number (use a different one when a page has two lists). */
  pageKey?: string;
  /** Singular and plural name of what is listed. */
  noun?: [string, string];
  className?: string;
}) {
  if (total === 0) return null;

  const href = (n: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (k === pageKey || v === undefined || v === "") continue;
      (Array.isArray(v) ? v : [v]).forEach((x) => p.append(k, x));
    }
    if (n > 1) p.set(pageKey, String(n));
    const qs = p.toString();
    return qs ? `${path}?${qs}` : path;
  };

  const from = (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, total);
  const arrow = "grid size-9 place-items-center rounded-xl border border-line-strong bg-white text-body transition hover:border-brand-300 hover:text-brand-700";
  const off = "pointer-events-none opacity-35";

  return (
    <nav aria-label="Pages" className={cn("flex flex-col gap-3 border-t border-line px-4 py-3.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-5", className)}>
      <p className="text-muted">
        {pages > 1 ? (
          <>
            Showing <span className="font-semibold tabular-nums text-body">{from}–{to}</span> of{" "}
          </>
        ) : null}
        <span className="font-semibold tabular-nums text-body">{total}</span> {total === 1 ? noun[0] : noun[1]}
      </p>

      {pages > 1 && (
        <div className="flex items-center justify-between gap-1.5 sm:justify-end">
          <Link href={href(page - 1)} aria-label="Previous page" aria-disabled={page <= 1} className={cn(arrow, page <= 1 && off)}>
            <ChevronLeft className="size-4" />
          </Link>

          <span className="px-2 text-[13px] font-semibold text-body sm:hidden">
            Page {page} of {pages}
          </span>

          <div className="hidden items-center gap-1.5 sm:flex">
            {pageList(page, pages).map((n, i) =>
              n === "gap" ? (
                <span key={`gap-${i}`} className="w-6 text-center text-muted">
                  …
                </span>
              ) : (
                <Link
                  key={n}
                  href={href(n)}
                  aria-current={n === page ? "page" : undefined}
                  className={cn(
                    "grid h-9 min-w-9 place-items-center rounded-xl px-2.5 text-[13px] font-semibold tabular-nums transition",
                    n === page ? "bg-brand-600 text-white shadow-sm shadow-brand-900/20" : "text-body hover:bg-canvas hover:text-brand-700"
                  )}
                >
                  {n}
                </Link>
              )
            )}
          </div>

          <Link href={href(page + 1)} aria-label="Next page" aria-disabled={page >= pages} className={cn(arrow, page >= pages && off)}>
            <ChevronRight className="size-4" />
          </Link>
        </div>
      )}
    </nav>
  );
}
