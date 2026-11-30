import { query } from "./db";

export async function getSettings(): Promise<Record<string, string>> {
  const rows = await query<{ key: string; value: string | null }>("SELECT `key`, `value` FROM settings");
  return Object.fromEntries(rows.map((r) => [r.key, r.value ?? ""]));
}
