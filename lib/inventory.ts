import { query } from "./db";

/** Units come from Masters > Units. */
export type Unit = string;

export const ADJUST_TYPES: Record<string, { label: string; sign: 1 | -1 }> = {
  spoiled: { label: "Spoiled", sign: -1 },
  damaged: { label: "Damaged", sign: -1 },
  expired: { label: "Expired", sign: -1 },
  correction: { label: "Count correction", sign: 1 },
};

export const TXN_LABEL: Record<string, string> = {
  opening: "Opening stock",
  purchase: "Purchased",
  issue: "Issued to kitchen",
  spoiled: "Spoiled",
  damaged: "Damaged",
  expired: "Expired",
  correction: "Count correction",
};

export type StockRow = {
  id: number;
  name: string;
  category_id: number;
  category: string;
  unit: Unit;
  min_stock: number;
  perishable: number;
  is_active: number;
  stock: number;
  last_purchase: string | null;
  last_rate: number | null;
};

export async function stockLevels(opts: { categoryId?: number; q?: string; activeOnly?: boolean } = {}): Promise<StockRow[]> {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (opts.activeOnly !== false) where.push("i.is_active = 1");
  if (opts.categoryId) {
    where.push("i.category_id = ?");
    params.push(opts.categoryId);
  }
  if (opts.q) {
    where.push("i.name LIKE ?");
    params.push(`%${opts.q}%`);
  }
  return query<StockRow>(
    `SELECT i.id, i.name, i.category_id, c.name AS category, i.unit, i.min_stock, i.perishable, i.is_active,
            COALESCE((SELECT SUM(t.qty_change) FROM stock_transactions t WHERE t.item_id = i.id), 0) AS stock,
            (SELECT MAX(p.purchase_date) FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id WHERE pi.item_id = i.id) AS last_purchase,
            (SELECT pi.rate FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id WHERE pi.item_id = i.id ORDER BY p.purchase_date DESC, pi.id DESC LIMIT 1) AS last_rate
       FROM inventory_items i JOIN item_categories c ON c.id = i.category_id
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY c.sort_order, i.name`,
    params
  );
}

/** Item categories (Masters > Item categories). Pass all=true to include switched-off ones. */
export async function categories(all = false) {
  return query<{ id: number; name: string; is_active: number }>(`SELECT id, name, is_active FROM item_categories ${all ? "" : "WHERE is_active = 1"} ORDER BY sort_order, name`);
}

export async function itemOptions() {
  return query<{ id: number; name: string; unit: Unit; category: string; stock: number; last_rate: number | null }>(
    `SELECT i.id, i.name, i.unit, c.name AS category,
            COALESCE((SELECT SUM(t.qty_change) FROM stock_transactions t WHERE t.item_id = i.id), 0) AS stock,
            (SELECT pi.rate FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id WHERE pi.item_id = i.id ORDER BY p.purchase_date DESC, pi.id DESC LIMIT 1) AS last_rate
       FROM inventory_items i JOIN item_categories c ON c.id = i.category_id WHERE i.is_active = 1 ORDER BY c.sort_order, i.name`
  );
}

export const money = (n: number | string | null | undefined, digits = 0) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(n ?? 0));

export function qty(n: number | string, unit?: string) {
  const v = Number(n);
  const s = Number.isInteger(v) ? String(v) : v.toFixed(v < 10 ? 2 : 1).replace(/\.?0+$/, "");
  return unit ? `${s} ${unit}` : s;
}

export function stockStatus(r: Pick<StockRow, "stock" | "min_stock">): "out" | "low" | "ok" {
  if (r.stock <= 0) return "out";
  if (r.stock <= r.min_stock) return "low";
  return "ok";
}
