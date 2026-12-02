"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAction } from "@/lib/rbac";
import { execute, isDuplicate, query, queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ADJUST_TYPES } from "@/lib/inventory";
import { isValidMaster } from "@/lib/masters";
import { deleteUpload, saveUpload, UploadError } from "@/lib/uploads";
import { str, today, type FormState } from "@/lib/utils";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const num = (v: string) => (v === "" ? NaN : Number(v));

// ---------- Items & suppliers ----------

export async function saveItemAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("inventory", Number(form.get("id")) ? "edit" : "add");
  const id = Number(str(form, "id")) || null;
  const name = str(form, "name");
  const categoryId = Number(str(form, "category_id"));
  const unit = str(form, "unit");
  const minStock = num(str(form, "min_stock") || "0");
  const opening = num(str(form, "opening_stock") || "0");
  const perishable = form.get("perishable") === "on" ? 1 : 0;
  const active = id ? (form.get("is_active") === "on" ? 1 : 0) : 1;
  const errors: Record<string, string> = {};
  if (name.length < 2) errors.name = "Enter the item name.";
  const current = id ? await queryOne<{ unit: string; category_id: number }>("SELECT unit, category_id FROM inventory_items WHERE id = ?", [id]) : null;
  if (!categoryId || (current?.category_id !== categoryId && !(await isValidMaster("item_category", String(categoryId))))) errors.category_id = "Choose a category.";
  if (!unit || (current?.unit !== unit && !(await isValidMaster("unit", unit)))) errors.unit = "Choose a unit.";
  if (!(minStock >= 0)) errors.min_stock = "Enter 0 or more.";
  if (!id && !(opening >= 0)) errors.opening_stock = "Enter 0 or more.";
  if (Object.keys(errors).length) return { errors };
  try {
    await transaction(async (conn) => {
      if (id) {
        await execute("UPDATE inventory_items SET name=?, category_id=?, unit=?, min_stock=?, perishable=?, is_active=? WHERE id=?", [name, categoryId, unit, minStock, perishable, active, id], conn);
        await audit(session.uid, "update", "inventory_item", id, { name, minStock }, conn);
      } else {
        const r = await execute("INSERT INTO inventory_items (name, category_id, unit, min_stock, perishable) VALUES (?, ?, ?, ?, ?)", [name, categoryId, unit, minStock, perishable], conn);
        if (opening > 0) {
          await execute("INSERT INTO stock_transactions (item_id, txn_date, type, qty_change, reason, created_by) VALUES (?, ?, 'opening', ?, 'Opening stock', ?)", [r.insertId, today(), opening, session.uid], conn);
        }
        await audit(session.uid, "create", "inventory_item", r.insertId, { name, opening }, conn);
      }
    });
  } catch (err) {
    if (isDuplicate(err, "uq_items_name")) return { errors: { name: "An item with this name already exists." } };
    throw err;
  }
  revalidatePath("/canteen/inventory", "layout");
  return { ok: true, message: id ? "Item updated." : "Item added." };
}

export async function saveSupplierAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("inventory", Number(form.get("id")) ? "edit" : "add");
  const id = Number(str(form, "id")) || null;
  const name = str(form, "name");
  const phone = str(form, "phone");
  const errors: Record<string, string> = {};
  if (name.length < 2) errors.name = "Enter the supplier name.";
  if (phone && !/^[0-9+\- ]{6,20}$/.test(phone)) errors.phone = "Enter a valid phone number.";
  if (Object.keys(errors).length) return { errors };
  const values = [name, str(form, "contact_person") || null, phone || null, str(form, "gstin").toUpperCase() || null, str(form, "address") || null];
  try {
    if (id) await execute("UPDATE suppliers SET name=?, contact_person=?, phone=?, gstin=?, address=? WHERE id=?", [...values, id]);
    else await execute("INSERT INTO suppliers (name, contact_person, phone, gstin, address) VALUES (?, ?, ?, ?, ?)", values);
  } catch (err) {
    if (isDuplicate(err, "uq_suppliers_name")) return { errors: { name: "A supplier with this name already exists." } };
    throw err;
  }
  await audit(session.uid, id ? "update" : "create", "supplier", id, { name });
  revalidatePath("/canteen/inventory", "layout");
  return { ok: true, message: id ? "Supplier updated." : "Supplier added." };
}

// ---------- Purchases ----------

type Line = { itemId: number; qty: number; rate: number };

export async function createPurchaseAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("inventory", "add");
  const date = str(form, "purchase_date");
  const supplierId = Number(str(form, "supplier_id")) || null;
  const paymentMode = str(form, "payment_mode");
  const noBillReason = str(form, "no_bill_reason");
  let lines: Line[] = [];
  try {
    lines = (JSON.parse(String(form.get("lines") ?? "[]")) as Line[]).filter((l) => l.itemId);
  } catch {}
  const files = form.getAll("bills").filter((f): f is File => f instanceof File && f.size > 0);

  const errors: Record<string, string> = {};
  if (!DATE.test(date) || date > today()) errors.purchase_date = "Choose the purchase date (not in the future).";
  if (!["cash", "upi", "bank", "credit"].includes(paymentMode)) errors.payment_mode = "Choose how it was paid.";
  if (!lines.length) errors.lines = "Add at least one item.";
  else if (lines.some((l) => !(Number(l.qty) > 0) || !(Number(l.rate) >= 0))) errors.lines = "Every item needs a quantity above 0 and a rate.";
  else if (new Set(lines.map((l) => l.itemId)).size !== lines.length) errors.lines = "The same item is listed twice. Combine them into one line.";
  if (!files.length && noBillReason.length < 3) errors.bills = "Upload the bill, or tick 'No bill' and give a reason.";
  if (files.length > 4) errors.bills = "Up to 4 files per purchase.";
  if (Object.keys(errors).length) return { message: "Please fix the highlighted fields.", errors };

  let saved: Awaited<ReturnType<typeof saveUpload>>[] = [];
  try {
    saved = await Promise.all(files.map((f) => saveUpload(f, "bills")));
  } catch (err) {
    if (err instanceof UploadError) return { message: err.message, errors: { bills: err.message } };
    throw err;
  }

  const purchaseId = await transaction(async (conn) => {
    const total = lines.reduce((a, l) => a + Math.round(Number(l.qty) * Number(l.rate) * 100) / 100, 0);
    const p = await execute(
      `INSERT INTO purchases (purchase_date, supplier_id, bill_no, payment_mode, total_amount, no_bill_reason, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [date, supplierId, str(form, "bill_no") || null, paymentMode, total, files.length ? null : noBillReason, str(form, "notes") || null, session.uid],
      conn
    );
    for (const l of lines) {
      const q = Number(l.qty);
      const rate = Number(l.rate);
      await execute("INSERT INTO purchase_items (purchase_id, item_id, quantity, rate, amount) VALUES (?, ?, ?, ?, ?)", [p.insertId, l.itemId, q, rate, Math.round(q * rate * 100) / 100], conn);
      await execute("INSERT INTO stock_transactions (item_id, txn_date, type, qty_change, purchase_id, created_by) VALUES (?, ?, 'purchase', ?, ?, ?)", [l.itemId, date, q, p.insertId, session.uid], conn);
    }
    for (const f of saved) {
      await execute("INSERT INTO purchase_bills (purchase_id, file_path, original_name, mime, size_bytes, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)", [p.insertId, f.path, f.originalName, f.mime, f.size, session.uid], conn);
    }
    await audit(session.uid, "create", "purchase", p.insertId, { total, items: lines.length, bills: saved.length }, conn);
    return p.insertId;
  });
  revalidatePath("/canteen/inventory", "layout");
  revalidatePath("/admin");
  redirect(`/canteen/inventory/purchases/${purchaseId}?created=1`);
}

export async function verifyPurchaseAction(form: FormData) {
  const session = await requireAction("inventory", "edit");
  if (session.role !== "admin") return; // purchases are checked by the hostel office, not by the canteen
  const id = Number(str(form, "id"));
  await execute("UPDATE purchases SET status='verified', verified_by=?, verified_at=NOW() WHERE id=? AND status='pending'", [session.uid, id]);
  await audit(session.uid, "verify", "purchase", id);
  revalidatePath("/canteen/inventory", "layout");
}

export async function deletePurchaseAction(form: FormData) {
  const session = await requireAction("inventory", "delete");
  const id = Number(str(form, "id"));
  const p = await queryOne<{ status: string; created_by: number | null }>("SELECT status, created_by FROM purchases WHERE id = ?", [id]);
  if (!p || p.status !== "pending" || (session.role !== "admin" && p.created_by !== session.uid)) return;
  const bills = await query<{ file_path: string }>("SELECT file_path FROM purchase_bills WHERE purchase_id = ?", [id]);
  // Stock rows and bill rows cascade with the purchase
  await execute("DELETE FROM purchases WHERE id = ?", [id]);
  await Promise.all(bills.map((b) => deleteUpload(b.file_path)));
  await audit(session.uid, "delete", "purchase", id);
  revalidatePath("/canteen/inventory", "layout");
  redirect("/canteen/inventory/purchases");
}

// ---------- Issue & adjust ----------

async function lockedStock(itemIds: number[], conn: Parameters<Parameters<typeof transaction>[0]>[0]) {
  if (!itemIds.length) return new Map<number, { name: string; unit: string; stock: number }>();
  // Lock the item rows so two people can't issue the same stock at once
  await query(`SELECT id FROM inventory_items WHERE id IN (${itemIds.map(() => "?").join(",")}) FOR UPDATE`, itemIds, conn);
  const rows = await query<{ id: number; name: string; unit: string; stock: number }>(
    `SELECT i.id, i.name, i.unit, COALESCE(SUM(t.qty_change), 0) AS stock
       FROM inventory_items i LEFT JOIN stock_transactions t ON t.item_id = i.id
      WHERE i.id IN (${itemIds.map(() => "?").join(",")}) GROUP BY i.id`,
    itemIds,
    conn
  );
  return new Map(rows.map((r) => [r.id, { name: r.name, unit: r.unit, stock: Number(r.stock) }]));
}

export async function issueStockAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("inventory", "edit");
  const date = str(form, "txn_date");
  const meal = str(form, "meal_code") || null;
  let lines: { itemId: number; qty: number }[] = [];
  try {
    lines = (JSON.parse(String(form.get("lines") ?? "[]")) as { itemId: number; qty: number }[]).filter((l) => l.itemId);
  } catch {}
  if (!DATE.test(date) || date > today()) return { message: "Choose a valid date (not in the future)." };
  if (!lines.length) return { message: "Add at least one item." };
  if (lines.some((l) => !(Number(l.qty) > 0))) return { message: "Every item needs a quantity above 0." };
  if (new Set(lines.map((l) => l.itemId)).size !== lines.length) return { message: "The same item is listed twice." };

  const result = await transaction(async (conn) => {
    const stock = await lockedStock(lines.map((l) => Number(l.itemId)), conn);
    const short = lines.filter((l) => Number(l.qty) > (stock.get(Number(l.itemId))?.stock ?? 0) + 1e-9);
    if (short.length) {
      return short.map((l) => {
        const s = stock.get(Number(l.itemId));
        return `${s?.name}: only ${s?.stock ?? 0} ${s?.unit} in stock`;
      });
    }
    for (const l of lines) {
      await execute("INSERT INTO stock_transactions (item_id, txn_date, type, qty_change, meal_code, created_by) VALUES (?, ?, 'issue', ?, ?, ?)", [l.itemId, date, -Number(l.qty), meal, session.uid], conn);
    }
    await audit(session.uid, "issue", "stock", null, { date, meal, lines }, conn);
    return null;
  });
  if (result) return { message: `Not enough stock. ${result.join("; ")}.` };
  revalidatePath("/canteen/inventory", "layout");
  return { ok: true, message: `${lines.length} item${lines.length > 1 ? "s" : ""} issued to the kitchen.` };
}

export async function adjustStockAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("inventory", "edit");
  const itemId = Number(str(form, "item_id"));
  const type = str(form, "type");
  const q = num(str(form, "qty"));
  const direction = str(form, "direction") === "add" ? 1 : -1;
  const reason = str(form, "reason");
  if (!ADJUST_TYPES[type]) return { errors: { type: "Choose what happened." } };
  if (!(q > 0)) return { errors: { qty: "Enter a quantity above 0." } };
  if (reason.length < 3) return { errors: { reason: "Add a short note." } };
  const sign = type === "correction" ? direction : -1;

  const err = await transaction(async (conn) => {
    const stock = (await lockedStock([itemId], conn)).get(itemId);
    if (!stock) return "Item not found.";
    if (sign < 0 && q > stock.stock + 1e-9) return `Only ${stock.stock} ${stock.unit} in stock.`;
    await execute("INSERT INTO stock_transactions (item_id, txn_date, type, qty_change, reason, created_by) VALUES (?, ?, ?, ?, ?, ?)", [itemId, today(), type, sign * q, reason, session.uid], conn);
    await audit(session.uid, "adjust", "stock", itemId, { type, qty: sign * q, reason }, conn);
    return null;
  });
  if (err) return { errors: { qty: err } };
  revalidatePath("/canteen/inventory", "layout");
  return { ok: true, message: "Stock updated." };
}

// ---------- Physical stock count ----------

export type CountChange = { itemId: number; name: string; unit: string; from: number; to: number };
export type CountState =
  | { ok: true; message: string; counted: number; changes: CountChange[]; note: string }
  | { ok?: false; message: string; stale?: boolean }
  | null;

/** Quantities are stored to 3 decimals; anything smaller is the same count. */
const round3 = (n: number) => Math.round(n * 1000) / 1000;

export async function saveStockCountAction(_prev: CountState, form: FormData): Promise<CountState> {
  const session = await requireAction("inventory", "edit");
  const note = str(form, "note").slice(0, 200);
  let raw: { itemId: number; counted: string | number; seen: string | number }[] = [];
  try {
    raw = JSON.parse(String(form.get("counts") ?? "[]"));
  } catch {}
  if (!Array.isArray(raw)) raw = [];
  const lines = raw
    .filter((l) => l && Number(l.itemId) > 0 && String(l.counted ?? "").trim() !== "")
    .map((l) => ({ itemId: Number(l.itemId), counted: Number(l.counted), seen: Number(l.seen) }));
  if (!lines.length) return { message: "Enter the counted quantity for at least one item." };
  if (lines.some((l) => !Number.isFinite(l.counted) || l.counted < 0 || l.counted >= 1e7)) return { message: "Counted quantities must be 0 or more." };
  if (new Set(lines.map((l) => l.itemId)).size !== lines.length) return { message: "An item is listed twice." };

  const reason = note ? `Stock count: ${note}` : "Stock count";
  const result = await transaction(async (conn) => {
    const ids = lines.map((l) => l.itemId);
    const stock = await lockedStock(ids, conn);
    const active = await query<{ id: number }>(`SELECT id FROM inventory_items WHERE is_active = 1 AND id IN (${ids.map(() => "?").join(",")})`, ids, conn);
    const isActive = new Set(active.map((r) => Number(r.id)));
    const missing = lines.filter((l) => !stock.has(l.itemId) || !isActive.has(l.itemId));
    if (missing.length) return { error: "Some items are no longer in use. Refresh the page and count again.", stale: true };
    // Stock moved (an issue or purchase) since the sheet was opened: counts may no longer match
    const moved = lines.filter((l) => Number.isFinite(l.seen) && Math.abs(round3(stock.get(l.itemId)!.stock) - round3(l.seen)) >= 0.0005);
    if (moved.length) {
      const names = moved.map((l) => stock.get(l.itemId)!.name).join(", ");
      return { error: `Stock changed since you opened this sheet for: ${names}. The figures have been refreshed; check those counts and save again.`, stale: true };
    }
    const changes: CountChange[] = [];
    for (const l of lines) {
      const s = stock.get(l.itemId)!;
      const from = round3(s.stock);
      const to = round3(l.counted);
      const diff = round3(to - from);
      if (Math.abs(diff) < 0.0005) continue;
      await execute("INSERT INTO stock_transactions (item_id, txn_date, type, qty_change, reason, created_by) VALUES (?, ?, 'correction', ?, ?, ?)", [l.itemId, today(), diff, reason, session.uid], conn);
      changes.push({ itemId: l.itemId, name: s.name, unit: s.unit, from, to });
    }
    await audit(
      session.uid,
      "count",
      "stock",
      null,
      { note: note || null, counted: lines.length, adjusted: changes.length, changes: changes.map((c) => ({ itemId: c.itemId, from: c.from, to: c.to })) },
      conn
    );
    return { changes };
  });
  if ("error" in result) return { message: result.error ?? "", stale: result.stale };
  revalidatePath("/canteen/inventory", "layout");
  const n = result.changes.length;
  return {
    ok: true,
    counted: lines.length,
    changes: result.changes,
    note,
    message: n ? `Stock count saved. ${n} item${n === 1 ? "" : "s"} adjusted to the counted quantity.` : "Stock count saved. Every counted item matched the system stock.",
  };
}
