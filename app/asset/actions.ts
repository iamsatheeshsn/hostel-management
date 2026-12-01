"use server";

import { revalidatePath } from "next/cache";
import { requireAction } from "@/lib/rbac";
import { execute, isDuplicate, queryOne } from "@/lib/db";
import { audit } from "@/lib/audit";
import { addAssets, AssetError, moveAssets, parseLoc, setAssetStatus } from "@/lib/assets";
import { isValidMaster } from "@/lib/masters";
import { str, type FormState } from "@/lib/utils";

const done = () => revalidatePath("/asset", "layout");
const num = (v: string) => (v === "" ? null : Number(v));
const date = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

function details(form: FormData, errors: Record<string, string>) {
  const cost = str(form, "cost");
  if (cost && (!Number.isFinite(Number(cost)) || Number(cost) < 0)) errors.cost = "Enter the cost per item in rupees, e.g. 1250.";
  const purchase = date(str(form, "purchase_date"));
  const warranty = date(str(form, "warranty_until"));
  if (purchase && warranty && warranty < purchase) errors.warranty_until = "Warranty can't end before the purchase date.";
  return {
    purchase_date: purchase,
    cost: num(cost),
    supplier: str(form, "supplier") || null,
    warranty_until: warranty,
    notes: str(form, "notes").slice(0, 255) || null,
  };
}

/** Adds one or many assets; a new asset type can be created on the way. */
export async function addAssetsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("assets", "add");
  const errors: Record<string, string> = {};
  const values = Object.fromEntries([...form.keys()].map((k) => [k, str(form, k)]));
  let typeId = Number(str(form, "type_id")) || 0;
  const newType = str(form, "type_id") === "new";
  const qty = Number(str(form, "qty"));
  const loc = parseLoc(str(form, "loc"));
  if (!Number.isInteger(qty) || qty < 1 || qty > 1000) errors.qty = "Enter how many, from 1 to 1000.";
  if (!loc) errors.loc = "Choose where these assets are kept.";
  const d = details(form, errors);

  if (newType) {
    const name = str(form, "new_name");
    const category = str(form, "new_category");
    const prefix = str(form, "new_prefix").toUpperCase();
    if (name.length < 2) errors.new_name = "Name the new asset type, e.g. Study chair.";
    if (!(await isValidMaster("asset_category", category))) errors.new_category = "Choose a category.";
    if (!/^[A-Z]{2,5}$/.test(prefix)) errors.new_prefix = "Use 2 to 5 capital letters, e.g. CHR.";
    if (Object.keys(errors).length) return { message: "Please fix the highlighted fields.", errors, values };
    try {
      const r = await execute("INSERT INTO asset_types (name, category, prefix) VALUES (?, ?, ?)", [name, category, prefix]);
      typeId = r.insertId;
      await audit(session.uid, "create", "asset_type", typeId, { name, prefix });
    } catch (err) {
      if (isDuplicate(err, "uq_asset_type_prefix")) return { message: "Please fix the highlighted fields.", errors: { new_prefix: "Another asset type already uses this prefix." }, values };
      if (isDuplicate(err)) return { message: "Please fix the highlighted fields.", errors: { new_name: "This asset type already exists: pick it from the list." }, values };
      throw err;
    }
  } else if (!typeId) errors.type_id = "Choose the kind of asset.";
  if (Object.keys(errors).length) return { message: "Please fix the highlighted fields.", errors, values };

  try {
    const r = await addAssets(typeId, qty, loc!, d, session.uid);
    done();
    return { ok: true, message: r.count === 1 ? `${r.first} added.` : `${r.count} assets added: ${r.first} to ${r.last}.`, values: { firstId: String(r.firstId), first: r.first, last: r.last } };
  } catch (err) {
    if (err instanceof AssetError) return { message: err.message, values };
    throw err;
  }
}

export async function moveAssetsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("assets", "edit");
  const ids = str(form, "ids").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const loc = parseLoc(str(form, "loc"));
  if (!loc) return { errors: { loc: "Choose where to move them." } };
  try {
    const n = await moveAssets(ids, loc, str(form, "note").slice(0, 255) || null, session.uid);
    done();
    return { ok: true, message: n === 0 ? "Nothing to move: they are already there." : n === 1 ? "1 asset moved." : `${n} assets moved.` };
  } catch (err) {
    if (err instanceof AssetError) return { message: err.message };
    throw err;
  }
}

export async function setStatusAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("assets", "edit");
  try {
    await setAssetStatus(Number(str(form, "id")), str(form, "status"), str(form, "note").slice(0, 255) || null, session.uid);
    done();
    return { ok: true, message: "Status updated." };
  } catch (err) {
    if (err instanceof AssetError) return { message: err.message };
    throw err;
  }
}

export async function updateAssetAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("assets", "edit");
  const id = Number(str(form, "id"));
  const errors: Record<string, string> = {};
  const d = details(form, errors);
  if (Object.keys(errors).length) return { errors };
  await execute("UPDATE assets SET purchase_date = ?, cost = ?, supplier = ?, warranty_until = ?, notes = ? WHERE id = ?", [
    d.purchase_date,
    d.cost,
    d.supplier,
    d.warranty_until,
    d.notes,
    id,
  ]);
  await audit(session.uid, "update", "asset", id);
  done();
  return { ok: true, message: "Details saved." };
}

// ---------- Setup ----------
export async function saveTypeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("assets", "edit");
  const id = Number(str(form, "id")) || 0;
  const name = str(form, "name");
  const category = str(form, "category");
  const prefix = str(form, "prefix").toUpperCase();
  const active = form.get("is_active") === "on" || !id;
  const errors: Record<string, string> = {};
  if (name.length < 2) errors.name = "Enter a name, e.g. Study chair.";
  if (!(await isValidMaster("asset_category", category))) errors.category = "Choose a category.";
  if (!/^[A-Z]{2,5}$/.test(prefix)) errors.prefix = "Use 2 to 5 capital letters, e.g. CHR.";
  if (id) {
    const cur = await queryOne<{ prefix: string; used: number }>("SELECT t.prefix, (SELECT COUNT(*) FROM assets a WHERE a.asset_type_id = t.id) AS used FROM asset_types t WHERE t.id = ?", [id]);
    if (cur && Number(cur.used) > 0 && cur.prefix !== prefix) errors.prefix = "Assets already use this prefix, so it can't change.";
  }
  if (Object.keys(errors).length) return { errors, values: { name, category, prefix } };
  try {
    if (id) await execute("UPDATE asset_types SET name = ?, category = ?, prefix = ?, is_active = ? WHERE id = ?", [name, category, prefix, active ? 1 : 0, id]);
    else await execute("INSERT INTO asset_types (name, category, prefix) VALUES (?, ?, ?)", [name, category, prefix]);
  } catch (err) {
    if (isDuplicate(err, "uq_asset_type_prefix")) return { errors: { prefix: "Another type already uses this prefix." }, values: { name, category, prefix } };
    if (isDuplicate(err)) return { errors: { name: "This asset type already exists." }, values: { name, category, prefix } };
    throw err;
  }
  await audit(session.uid, id ? "update" : "create", "asset_type", id || null, { name, prefix });
  done();
  return { ok: true, message: id ? "Asset type saved." : "Asset type added." };
}

export async function savePlaceAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireAction("assets", "edit");
  const id = Number(str(form, "id")) || 0;
  const name = str(form, "name");
  const code = str(form, "code").toUpperCase();
  const active = form.get("is_active") === "on" || !id;
  const errors: Record<string, string> = {};
  if (name.length < 2) errors.name = "Enter a name, e.g. Laundry room.";
  if (!/^[A-Z0-9]{2,6}$/.test(code)) errors.code = "Use 2 to 6 letters or numbers, e.g. LDY.";
  if (Object.keys(errors).length) return { errors, values: { name, code } };
  try {
    if (id) await execute("UPDATE places SET name = ?, code = ?, is_active = ? WHERE id = ?", [name, code, active ? 1 : 0, id]);
    else await execute("INSERT INTO places (name, code, sort_order) VALUES (?, ?, (SELECT COALESCE(MAX(p.sort_order), 0) + 1 FROM places p))", [name, code]);
  } catch (err) {
    if (isDuplicate(err)) return { errors: { name: "A place with this name or code already exists." }, values: { name, code } };
    throw err;
  }
  await audit(session.uid, id ? "update" : "create", "place", id || null, { name });
  done();
  return { ok: true, message: id ? "Place saved." : "Place added." };
}
