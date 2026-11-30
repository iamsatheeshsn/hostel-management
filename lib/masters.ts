import { execute, query, queryOne, transaction } from "./db";
import { audit } from "./audit";
import { DomainError } from "./hostel";

/** Category code, e.g. "course" or an admin-created one like "scholarship_type". */
export type MasterType = string;

/** How built-in lists are stored on records. Admin-created lists store the value id. */
const SYSTEM: Record<string, { storedAs: "code" | "label" | "id"; usedIn: string; example: string }> = {
  course: { storedAs: "label", usedIn: "students", example: "B.Tech" },
  department: { storedAs: "label", usedIn: "students", example: "Computer Science" },
  item_category: { storedAs: "id", usedIn: "canteen items", example: "Bakery" },
  unit: { storedAs: "code", usedIn: "canteen items", example: "box" },
  waste_reason: { storedAs: "code", usedIn: "waste entries", example: "Power cut" },
  leave_type: { storedAs: "code", usedIn: "leave requests", example: "College trip" },
  exit_reason: { storedAs: "label", usedIn: "students who left", example: "Internship elsewhere" },
  complaint_category: { storedAs: "code", usedIn: "complaints and technicians", example: "Pest control" },
  asset_category: { storedAs: "code", usedIn: "asset types", example: "Sports equipment" },
};

export type MasterDef = {
  id: number;
  type: MasterType;
  title: string;
  singular: string;
  description: string;
  group: string;
  isSystem: boolean;
  showOnStudent: boolean;
  isRequired: boolean;
  isActive: boolean;
  sortOrder: number;
  storedAs: "code" | "label" | "id";
  usedIn: string;
  example: string;
};

type CatRow = { id: number; code: string; title: string; singular: string; description: string | null; group_name: string; is_system: number; show_on_student: number; is_required: number; sort_order: number; is_active: number };

function toDef(r: CatRow): MasterDef {
  const sys = SYSTEM[r.code];
  return {
    id: r.id,
    type: r.code,
    title: r.title,
    singular: r.singular,
    description: r.description ?? "",
    group: r.group_name,
    isSystem: !!r.is_system,
    showOnStudent: !!r.show_on_student,
    isRequired: !!r.is_required,
    isActive: !!r.is_active,
    sortOrder: r.sort_order,
    storedAs: sys?.storedAs ?? "id",
    usedIn: sys?.usedIn ?? (r.show_on_student ? "the student form" : "no form yet (list only)"),
    example: sys?.example ?? "",
  };
}

export async function listCategories(): Promise<MasterDef[]> {
  return (await query<CatRow>("SELECT * FROM master_categories ORDER BY is_system DESC, sort_order, title")).map(toDef);
}

export async function getCategory(code: string): Promise<MasterDef | null> {
  const r = await queryOne<CatRow>("SELECT * FROM master_categories WHERE code = ?", [code]);
  return r ? toDef(r) : null;
}

export type MasterValue = { id: number; code: string; label: string; sort_order: number; is_active: number; used: number };

async function usage(def: MasterDef, v: { id: number; code: string; label: string }): Promise<number> {
  const one = async (sql: string, p: (string | number)[]) => (await queryOne<{ n: number }>(sql, p))?.n ?? 0;
  switch (def.type) {
    case "course":
      return one("SELECT COUNT(*) AS n FROM students WHERE course = ?", [v.label]);
    case "department":
      return one("SELECT COUNT(*) AS n FROM students WHERE department = ?", [v.label]);
    case "item_category":
      return one("SELECT COUNT(*) AS n FROM inventory_items WHERE category_id = ?", [v.id]);
    case "unit":
      return one("SELECT COUNT(*) AS n FROM inventory_items WHERE unit = ?", [v.code]);
    case "leave_type":
      return one("SELECT COUNT(*) AS n FROM leave_requests WHERE leave_type = ?", [v.code]);
    case "waste_reason":
      return one("SELECT COUNT(*) AS n FROM food_production WHERE waste_reason = ?", [v.code]);
    case "exit_reason":
      return one("SELECT COUNT(*) AS n FROM students WHERE exit_reason = ?", [v.label]);
    case "complaint_category":
      return one("SELECT (SELECT COUNT(*) FROM complaints WHERE category = ?) + (SELECT COUNT(*) FROM technicians WHERE trade = ?) AS n", [v.code, v.code]);
    case "asset_category":
      return one("SELECT COUNT(*) AS n FROM asset_types WHERE category = ?", [v.code]);
    default:
      return one("SELECT COUNT(*) AS n FROM student_master_values WHERE value_id = ?", [v.id]);
  }
}

/** All values of a list, with how many records use each. */
export async function listMaster(type: MasterType): Promise<MasterValue[]> {
  const def = await getCategory(type);
  if (!def) return [];
  const rows =
    type === "item_category"
      ? await query<Omit<MasterValue, "used">>("SELECT id, CAST(id AS CHAR) AS code, name AS label, sort_order, is_active FROM item_categories ORDER BY sort_order, name")
      : await query<Omit<MasterValue, "used">>("SELECT id, code, label, sort_order, is_active FROM master_values WHERE type = ? ORDER BY sort_order, label", [type]);
  return Promise.all(rows.map(async (r) => ({ ...r, used: await usage(def, r) })));
}

/** Active options for a form select: [{ value, label }] in display order. `keep` keeps a switched-off value a record already uses. */
export async function masterOptions(type: MasterType, keep?: string | null) {
  let rows: { value: string; label: string; is_active: number }[];
  if (type === "item_category") {
    rows = await query("SELECT CAST(id AS CHAR) AS value, name AS label, is_active FROM item_categories ORDER BY sort_order, name");
  } else {
    const storedAs = SYSTEM[type]?.storedAs ?? "id";
    const col = storedAs === "label" ? "label" : storedAs === "code" ? "code" : "CAST(id AS CHAR)";
    rows = await query(`SELECT ${col} AS value, label, is_active FROM master_values WHERE type = ? ORDER BY sort_order, label`, [type]);
  }
  return rows.filter((r) => r.is_active || (keep && r.value === keep)).map(({ value, label }) => ({ value, label }));
}

/** code → label lookup for showing stored codes. */
export async function masterLabels(type: MasterType) {
  const rows = await query<{ code: string; label: string }>("SELECT code, label FROM master_values WHERE type = ?", [type]);
  return Object.fromEntries(rows.map((r) => [r.code, r.label])) as Record<string, string>;
}

/** Is this stored value an active option of the list? */
export async function isValidMaster(type: MasterType, value: string) {
  if (!value) return false;
  if (type === "item_category") return !!(await queryOne("SELECT id FROM item_categories WHERE id = ? AND is_active = 1", [Number(value)]));
  const storedAs = SYSTEM[type]?.storedAs ?? "id";
  const col = storedAs === "label" ? "label" : storedAs === "code" ? "code" : "id";
  return !!(await queryOne(`SELECT id FROM master_values WHERE type = ? AND ${col} = ? AND is_active = 1`, [type, storedAs === "id" ? Number(value) : value]));
}

const slug = (s: string, max = 40) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, max) || "item";

// ---------- values ----------

export async function saveMaster(type: MasterType, input: { id?: number; label: string; sort: number; active: boolean }, byUser: number) {
  const label = input.label.trim().replace(/\s+/g, " ");
  if (label.length < 1 || label.length > 80) throw new DomainError("Enter a name (up to 80 characters).");
  const def = await getCategory(type);
  if (!def) throw new DomainError("Unknown list.");
  await transaction(async (conn) => {
    if (type === "item_category") {
      const clash = await queryOne<{ id: number }>("SELECT id FROM item_categories WHERE name = ? AND id <> ?", [label, input.id ?? 0], conn);
      if (clash) throw new DomainError(`"${label}" already exists.`);
      if (input.id) await execute("UPDATE item_categories SET name = ?, sort_order = ?, is_active = ? WHERE id = ?", [label, input.sort, input.active ? 1 : 0, input.id], conn);
      else await execute("INSERT INTO item_categories (name, sort_order) VALUES (?, ?)", [label, input.sort], conn);
    } else {
      const clash = await queryOne<{ id: number }>("SELECT id FROM master_values WHERE type = ? AND label = ? AND id <> ?", [type, label, input.id ?? 0], conn);
      if (clash) throw new DomainError(`"${label}" already exists.`);
      if (input.id) {
        const old = await queryOne<{ label: string }>("SELECT label FROM master_values WHERE id = ? AND type = ?", [input.id, type], conn);
        if (!old) throw new DomainError("Not found.");
        await execute("UPDATE master_values SET label = ?, sort_order = ?, is_active = ? WHERE id = ?", [label, input.sort, input.active ? 1 : 0, input.id], conn);
        // These lists store the name on the record, so a rename updates the records too
        if (def.storedAs === "label" && old.label !== label) {
          const col = type === "course" ? "course" : type === "department" ? "department" : "exit_reason";
          await execute(`UPDATE students SET ${col} = ? WHERE ${col} = ?`, [label, old.label], conn);
        }
      } else {
        let code = slug(label);
        for (let i = 2; await queryOne("SELECT id FROM master_values WHERE type = ? AND code = ?", [type, code], conn); i++) code = `${slug(label, 36)}_${i}`;
        await execute("INSERT INTO master_values (type, code, label, sort_order) VALUES (?, ?, ?, ?)", [type, code, label, input.sort], conn);
      }
    }
    await audit(byUser, input.id ? "update" : "create", "master", `${type}:${input.id ?? "new"}`, { label, active: input.active }, conn);
  });
}

export async function deleteMaster(type: MasterType, id: number, byUser: number) {
  const def = await getCategory(type);
  if (!def) throw new DomainError("Unknown list.");
  const row =
    type === "item_category"
      ? await queryOne<{ id: number; code: string; label: string }>("SELECT id, CAST(id AS CHAR) AS code, name AS label FROM item_categories WHERE id = ?", [id])
      : await queryOne<{ id: number; code: string; label: string }>("SELECT id, code, label FROM master_values WHERE id = ? AND type = ?", [id, type]);
  if (!row) throw new DomainError("Not found.");
  const used = await usage(def, row);
  if (used) throw new DomainError(`"${row.label}" is used by ${used} record${used > 1 ? "s" : ""}. Switch it off instead, so it no longer appears in forms.`);
  await execute(type === "item_category" ? "DELETE FROM item_categories WHERE id = ?" : "DELETE FROM master_values WHERE id = ?", [id]);
  await audit(byUser, "delete", "master", `${type}:${id}`, { label: row.label });
}

export async function masterCounts() {
  const rows = await query<{ type: string; total: number; active: number }>("SELECT type, COUNT(*) AS total, SUM(is_active) AS active FROM master_values GROUP BY type");
  const cats = await queryOne<{ total: number; active: number }>("SELECT COUNT(*) AS total, SUM(is_active) AS active FROM item_categories");
  const map = Object.fromEntries(rows.map((r) => [r.type, { total: Number(r.total), active: Number(r.active) }]));
  map.item_category = { total: Number(cats?.total ?? 0), active: Number(cats?.active ?? 0) };
  return map as Record<string, { total: number; active: number }>;
}

// ---------- categories (new lists) ----------

export type CategoryInput = { title: string; singular: string; description: string; group: string; showOnStudent: boolean; isRequired: boolean; active: boolean };

function checkCategory(c: CategoryInput) {
  if (c.title.length < 2 || c.title.length > 60) throw new DomainError("Give the list a name (2–60 characters), e.g. Scholarship types.");
  if (c.singular.length < 2 || c.singular.length > 40) throw new DomainError("Say what one item is called (2–40 characters), e.g. scholarship type.");
  if (c.group.length > 40) throw new DomainError("Group name is too long.");
}

export async function createCategory(c: CategoryInput, byUser: number) {
  checkCategory(c);
  if (await queryOne("SELECT id FROM master_categories WHERE title = ?", [c.title])) throw new DomainError(`A list called "${c.title}" already exists.`);
  let code = slug(c.title, 26);
  for (let i = 2; SYSTEM[code] || (await queryOne("SELECT id FROM master_categories WHERE code = ?", [code])); i++) code = `${slug(c.title, 24)}_${i}`;
  const next = await queryOne<{ n: number }>("SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM master_categories");
  await execute(
    `INSERT INTO master_categories (code, title, singular, description, group_name, show_on_student, is_required, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [code, c.title, c.singular, c.description || null, c.group || "Other", c.showOnStudent ? 1 : 0, c.showOnStudent && c.isRequired ? 1 : 0, next?.n ?? 1]
  );
  await audit(byUser, "create", "master_category", code, { title: c.title });
  return code;
}

export async function updateCategory(code: string, c: CategoryInput, byUser: number) {
  const def = await getCategory(code);
  if (!def) throw new DomainError("Unknown list.");
  if (def.isSystem) {
    // Built-in lists: only the description can change
    await execute("UPDATE master_categories SET description = ? WHERE code = ?", [c.description || null, code]);
  } else {
    checkCategory(c);
    if (await queryOne("SELECT id FROM master_categories WHERE title = ? AND code <> ?", [c.title, code])) throw new DomainError(`A list called "${c.title}" already exists.`);
    await execute(
      "UPDATE master_categories SET title = ?, singular = ?, description = ?, group_name = ?, show_on_student = ?, is_required = ?, is_active = ? WHERE code = ?",
      [c.title, c.singular, c.description || null, c.group || "Other", c.showOnStudent ? 1 : 0, c.showOnStudent && c.isRequired ? 1 : 0, c.active ? 1 : 0, code]
    );
  }
  await audit(byUser, "update", "master_category", code, { title: c.title });
}

export async function deleteCategory(code: string, byUser: number) {
  const def = await getCategory(code);
  if (!def) throw new DomainError("Unknown list.");
  if (def.isSystem) throw new DomainError("Built-in lists can't be deleted.");
  const used = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM student_master_values WHERE category_code = ?", [code]);
  if (used?.n) throw new DomainError(`${used.n} student${used.n > 1 ? "s have" : " has"} a value from this list. Switch the list off instead.`);
  await execute("DELETE FROM master_categories WHERE code = ?", [code]); // values cascade
  await audit(byUser, "delete", "master_category", code, { title: def.title });
}

// ---------- custom lists on the student form ----------

export type StudentExtraField = { code: string; title: string; singular: string; required: boolean; options: { value: string; label: string }[] };

/** Active custom lists marked "show on student form", with options (keeping each student's current value). */
export async function studentExtraFields(current: Record<string, string> = {}): Promise<StudentExtraField[]> {
  const cats = await query<CatRow>("SELECT * FROM master_categories WHERE is_system = 0 AND is_active = 1 AND show_on_student = 1 ORDER BY sort_order, title");
  return Promise.all(
    cats.map(async (c) => ({ code: c.code, title: c.title, singular: c.singular, required: !!c.is_required, options: await masterOptions(c.code, current[c.code]) }))
  );
}

/** Current custom values of a student: { categoryCode: valueId } */
export async function studentExtraValues(studentId: number) {
  const rows = await query<{ category_code: string; value_id: number }>("SELECT category_code, value_id FROM student_master_values WHERE student_id = ?", [studentId]);
  return Object.fromEntries(rows.map((r) => [r.category_code, String(r.value_id)])) as Record<string, string>;
}

/** Labels for the student profile: [title, label] */
export async function studentExtraLabels(studentId: number) {
  return query<{ title: string; label: string }>(
    `SELECT c.title, v.label FROM student_master_values smv
       JOIN master_categories c ON c.code = smv.category_code JOIN master_values v ON v.id = smv.value_id
      WHERE smv.student_id = ? AND c.is_active = 1 ORDER BY c.sort_order, c.title`,
    [studentId]
  );
}

/** Validates and saves the extra drop-downs submitted with the student form (fields named x_<code>). */
export async function saveStudentExtras(studentId: number, form: FormData, check = true, dryRun = false) {
  const fields = await studentExtraFields(await studentExtraValues(studentId));
  const errors: Record<string, string> = {};
  const picks: { code: string; value: string }[] = [];
  for (const f of fields) {
    const v = String(form.get(`x_${f.code}`) ?? "").trim();
    if (!v) {
      if (f.required && check) errors[`x_${f.code}`] = `Choose a ${f.singular}.`;
      picks.push({ code: f.code, value: "" });
    } else if (!f.options.some((o) => o.value === v)) errors[`x_${f.code}`] = `Choose a ${f.singular} from the list.`;
    else picks.push({ code: f.code, value: v });
  }
  if (Object.keys(errors).length || dryRun) return errors;
  for (const p of picks) {
    if (p.value) {
      await execute(
        "INSERT INTO student_master_values (student_id, category_code, value_id) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE value_id = VALUES(value_id)",
        [studentId, p.code, Number(p.value)]
      );
    } else {
      await execute("DELETE FROM student_master_values WHERE student_id = ? AND category_code = ?", [studentId, p.code]);
    }
  }
  return {};
}

/** Checks the extra fields before a student is created (no student id yet). */
export async function checkStudentExtras(form: FormData) {
  const fields = await studentExtraFields();
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = String(form.get(`x_${f.code}`) ?? "").trim();
    if (!v && f.required) errors[`x_${f.code}`] = `Choose a ${f.singular}.`;
    else if (v && !f.options.some((o) => o.value === v)) errors[`x_${f.code}`] = `Choose a ${f.singular} from the list.`;
  }
  return errors;
}
