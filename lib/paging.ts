import { query, queryOne } from "./db";

/** Rows per page used by lists unless a page asks for something else. */
export const PER_PAGE = 15;

export type Page<T> = { rows: T[]; total: number; page: number; pages: number; perPage: number };

/** Reads ?page= (or another key) from search params. Always a whole number from 1. */
export function pageNumber(raw: string | string[] | undefined): number {
  const n = Math.floor(Number(Array.isArray(raw) ? raw[0] : raw));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/**
 * Runs a SELECT one page at a time. `sql` is the full query with its ORDER BY and no LIMIT.
 * The total is counted from the same query, and a page past the end shows the last page.
 */
export async function paginate<T>(sql: string, params: (string | number | null)[], rawPage: string | string[] | undefined, perPage = PER_PAGE): Promise<Page<T>> {
  const count = await queryOne<{ n: number }>(`SELECT COUNT(*) AS n FROM (${sql}) AS paged`, params);
  const total = Number(count?.n ?? 0);
  const pages = Math.max(1, Math.ceil(total / perPage));
  const page = Math.min(pageNumber(rawPage), pages);
  const rows = total ? await query<T>(`${sql} LIMIT ? OFFSET ?`, [...params, perPage, (page - 1) * perPage]) : [];
  return { rows, total, page, pages, perPage };
}

/** Pages an array that is already in memory (for lists built in code rather than SQL). */
export function paginateArray<T>(all: T[], rawPage: string | string[] | undefined, perPage = PER_PAGE): Page<T> {
  const total = all.length;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const page = Math.min(pageNumber(rawPage), pages);
  return { rows: all.slice((page - 1) * perPage, page * perPage), total, page, pages, perPage };
}
