import ExcelJS from "exceljs";
import { query } from "./db";
import { checkStudentMasters, studentSchema, zodErrors, type StudentInput } from "./student-core";
import { studentExtraFields } from "./masters";

/** Template columns, in order. The header text is what users see in Excel. */
export const IMPORT_COLUMNS: { key: keyof StudentInput; header: string; required?: boolean; example: string; width: number; list?: string[] }[] = [
  { key: "full_name", header: "Full name", required: true, example: "Arjun Menon", width: 22 },
  { key: "reg_no", header: "Register no", required: true, example: "HM2026201", width: 14 },
  { key: "gender", header: "Gender", required: true, example: "male", width: 10, list: ["male", "female", "other"] },
  { key: "dob", header: "Date of birth (YYYY-MM-DD)", example: "2006-04-12", width: 16 },
  { key: "course", header: "Course", example: "B.Tech", width: 12 },
  { key: "department", header: "Department", example: "Computer Science", width: 18 },
  { key: "year_of_study", header: "Year (1-6)", example: "1", width: 9 },
  { key: "mobile", header: "Mobile", required: true, example: "9876500001", width: 13 },
  { key: "email", header: "Email", required: true, example: "arjun.menon@college.edu", width: 26 },
  { key: "address", header: "Address", example: "Thrissur, Kerala", width: 22 },
  { key: "blood_group", header: "Blood group", example: "B+", width: 10 },
  { key: "food_preference", header: "Food (veg / non_veg)", required: true, example: "non_veg", width: 14, list: ["veg", "non_veg"] },
  { key: "allergies", header: "Allergies", example: "", width: 14 },
  { key: "joined_on", header: "Joined hostel (YYYY-MM-DD)", required: true, example: new Date().toISOString().slice(0, 10), width: 16 },
  { key: "parent_name", header: "Parent name", required: true, example: "Suresh Menon", width: 20 },
  { key: "parent_relation", header: "Relation", required: true, example: "father", width: 11, list: ["father", "mother", "guardian"] },
  { key: "parent_mobile", header: "Parent mobile", required: true, example: "9447600001", width: 13 },
  { key: "parent_whatsapp", header: "Parent WhatsApp", example: "", width: 13 },
  { key: "parent_email", header: "Parent email", example: "suresh.menon@example.com", width: 26 },
];

export async function buildTemplate() {
  const lists = await query<{ type: string; label: string }>("SELECT type, label FROM master_values WHERE type IN ('course','department') AND is_active = 1 ORDER BY sort_order, label");
  const extras = await studentExtraFields();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Students", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = [
    ...IMPORT_COLUMNS.map((c) => ({ header: c.required ? `${c.header} *` : c.header, key: c.key, width: c.width })),
    // Custom lists from Masters that are shown on the student form
    ...extras.map((x) => ({ header: x.required ? `${x.title} *` : x.title, key: `x_${x.code}`, width: Math.max(16, x.title.length + 4) })),
  ];
  ws.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF157256" } };
  });
  ws.addRow(Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, c.example])));
  // Text format so phone numbers and dates aren't changed by Excel
  IMPORT_COLUMNS.forEach((c, i) => {
    ws.getColumn(i + 1).numFmt = "@";
    if (c.list) {
      for (let r = 2; r <= 501; r++) ws.getCell(r, i + 1).dataValidation = { type: "list", allowBlank: !c.required, formulae: [`"${c.list.join(",")}"`] };
    }
  });
  // Course / department choices come from Masters, listed on a separate sheet
  const opts = wb.addWorksheet("Lists");
  (["course", "department"] as const).forEach((t, i) => {
    const vals = lists.filter((l) => l.type === t).map((l) => l.label);
    opts.getCell(1, i + 1).value = t === "course" ? "Courses" : "Departments";
    vals.forEach((v, r) => (opts.getCell(r + 2, i + 1).value = v));
    const col = IMPORT_COLUMNS.findIndex((c) => c.key === t) + 1;
    const letter = String.fromCharCode(64 + i + 1);
    if (vals.length) for (let r = 2; r <= 501; r++) ws.getCell(r, col).dataValidation = { type: "list", allowBlank: true, formulae: [`Lists!$${letter}$2:$${letter}$${vals.length + 1}`] };
  });
  extras.forEach((x, i) => {
    const listCol = 3 + i;
    const letter = String.fromCharCode(64 + listCol);
    opts.getCell(1, listCol).value = x.title;
    x.options.forEach((o, r) => (opts.getCell(r + 2, listCol).value = o.label));
    const col = IMPORT_COLUMNS.length + 1 + i;
    ws.getColumn(col).numFmt = "@";
    if (x.options.length)
      for (let r = 2; r <= 501; r++) ws.getCell(r, col).dataValidation = { type: "list", allowBlank: !x.required, formulae: [`Lists!$${letter}$2:$${letter}$${x.options.length + 1}`] };
  });
  const help = wb.addWorksheet("How to fill");
  help.getColumn(1).width = 110;
  [
    "Fill one student per row on the 'Students' sheet. Columns marked * are required.",
    "Delete the example row before importing.",
    "Mobile numbers: 10 digits, no +91 or spaces. Dates: YYYY-MM-DD, e.g. 2026-06-01.",
    "Gender: male / female / other. Food: veg / non_veg. Relation: father / mother / guardian. Course, department and any extra lists at the end: pick from the drop-down (managed in Masters).",
    "Students with the same parent mobile number are linked to one parent account (siblings).",
    "Logins for the student and parent are created automatically. Rooms are allocated afterwards.",
  ].forEach((t) => help.addRow([t]));
  return wb.xlsx.writeBuffer();
}

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("text" in v && v.text) return String(v.text);
    if ("result" in v && v.result !== undefined) return cellText(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("hyperlink" in v) return String((v as { text?: string }).text ?? "");
  }
  return String(v).trim();
}

export type PreviewRow = { row: number; data: Record<string, string>; errors: string[] };

/** Reads the uploaded workbook and checks every row (format, duplicates in the file and in the hostel). */
export async function previewImport(buf: ArrayBuffer): Promise<{ rows: PreviewRow[]; error?: string }> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf);
  } catch {
    return { rows: [], error: "This file couldn't be read. Please upload the .xlsx template." };
  }
  const ws = wb.getWorksheet("Students") ?? wb.worksheets[0];
  if (!ws) return { rows: [], error: "The file has no sheets." };

  // Map columns by header text so a re-ordered sheet still works
  const header = ws.getRow(1);
  const colFor = new Map<string, number>();
  const extras = await studentExtraFields();
  header.eachCell((cell, col) => {
    const h = cellText(cell.value).replace(/\s*\*$/, "").toLowerCase();
    const def = IMPORT_COLUMNS.find((c) => c.header.toLowerCase() === h);
    if (def) colFor.set(def.key, col);
    const x = extras.find((e) => e.title.toLowerCase() === h);
    if (x) colFor.set(`x_${x.code}`, col);
  });
  const missing = IMPORT_COLUMNS.filter((c) => c.required && !colFor.has(c.key)).map((c) => c.header);
  if (missing.length) return { rows: [], error: `Missing columns: ${missing.join(", ")}. Please use the template.` };

  const rows: PreviewRow[] = [];
  ws.eachRow((r, n) => {
    if (n === 1) return;
    const data: Record<string, string> = {};
    for (const c of IMPORT_COLUMNS) data[c.key] = colFor.has(c.key) ? cellText(r.getCell(colFor.get(c.key)!).value) : "";
    for (const x of extras) data[`x_${x.code}`] = colFor.has(`x_${x.code}`) ? cellText(r.getCell(colFor.get(`x_${x.code}`)!).value) : "";
    if (Object.values(data).every((v) => !v)) return;
    data.gender = data.gender.toLowerCase();
    data.food_preference = data.food_preference.toLowerCase().replace(/[\s-]/g, "_").replace("nonveg", "non_veg");
    data.parent_relation = data.parent_relation.toLowerCase();
    data.email = data.email.toLowerCase();
    data.parent_email = data.parent_email.toLowerCase();
    for (const k of ["mobile", "parent_mobile", "parent_whatsapp"]) data[k] = data[k].replace(/\D/g, "").slice(-10);
    rows.push({ row: n, data, errors: [] });
  });
  if (rows.length > 500) return { rows: [], error: "Up to 500 students per file, please split it." };

  for (const r of rows) {
    const res = studentSchema.safeParse(r.data);
    if (!res.success) r.errors.push(...Object.entries(zodErrors(res.error)).map(([k, m]) => `${IMPORT_COLUMNS.find((c) => c.key === k)?.header ?? k}: ${m}`));
    const m = await checkStudentMasters({ course: r.data.course, department: r.data.department });
    if (m.course) r.errors.push(`Course "${r.data.course}" is not in Masters > Courses`);
    if (m.department) r.errors.push(`Department "${r.data.department}" is not in Masters > Departments`);
    // Custom lists: turn the chosen name into its id, or flag it
    for (const x of extras) {
      const key = `x_${x.code}`;
      const text = r.data[key];
      if (!text) {
        if (x.required) r.errors.push(`${x.title}: choose a ${x.singular}`);
        continue;
      }
      const opt = x.options.find((o) => o.label.toLowerCase() === text.toLowerCase());
      if (opt) r.data[key] = opt.value;
      else r.errors.push(`${x.title}: "${text}" is not in the list`);
    }
  }
  // Duplicates inside the file
  for (const key of ["reg_no", "mobile", "email"] as const) {
    const seen = new Map<string, number>();
    for (const r of rows) {
      const v = r.data[key];
      if (!v) continue;
      if (seen.has(v)) r.errors.push(`Same ${key === "reg_no" ? "register no" : key} as row ${seen.get(v)}`);
      else seen.set(v, r.row);
    }
  }
  // Already in the hostel
  if (rows.length) {
    const regs = rows.map((r) => r.data.reg_no).filter(Boolean);
    const mobiles = rows.map((r) => r.data.mobile).filter(Boolean);
    const emails = rows.map((r) => r.data.email).filter(Boolean);
    const ph = (a: string[]) => (a.length ? a.map(() => "?").join(",") : "NULL");
    const existing = await query<{ reg_no: string; mobile: string; email: string }>(
      `SELECT reg_no, mobile, email FROM students WHERE reg_no IN (${ph(regs)}) OR mobile IN (${ph(mobiles)}) OR email IN (${ph(emails)})`,
      [...regs, ...mobiles, ...emails]
    );
    const users = await query<{ mobile: string | null; email: string | null }>(
      `SELECT mobile, email FROM users WHERE role <> 'parent' AND (mobile IN (${ph(mobiles)}) OR email IN (${ph(emails)}))`,
      [...mobiles, ...emails]
    );
    for (const r of rows) {
      if (existing.some((e) => e.reg_no === r.data.reg_no)) r.errors.push("Register no is already in the hostel");
      if (existing.some((e) => e.mobile === r.data.mobile) || users.some((u) => u.mobile === r.data.mobile)) r.errors.push("Mobile is already registered");
      if (existing.some((e) => e.email === r.data.email) || users.some((u) => u.email === r.data.email)) r.errors.push("Email is already registered");
    }
  }
  return { rows };
}
