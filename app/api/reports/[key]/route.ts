import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { apiAllows } from "@/lib/rbac";
import { audit } from "@/lib/audit";
import { getSettings } from "@/lib/settings";
import { reportByKey, reportColumns, totals, validRange, type ColType } from "@/lib/reports";

export const dynamic = "force-dynamic";

const FORMAT: Partial<Record<ColType, string>> = {
  int: "0",
  num: "#,##0.##",
  kg: '#,##0.0" kg"',
  money: '"₹"#,##0.00',
  pct: "0%",
  date: "dd-mmm-yyyy",
  datetime: "dd-mmm-yyyy hh:mm",
};

function toCell(v: unknown, type?: ColType) {
  if (v === null || v === undefined || v === "") return null;
  if (type === "date" || type === "datetime") {
    const s = String(v);
    const d = new Date(s.length === 10 ? `${s}T00:00:00Z` : `${s.replace(" ", "T")}Z`);
    return isNaN(d.getTime()) ? s : d;
  }
  if (type && type !== "text") return Number(v);
  return String(v);
}

/** Downloads a report as an Excel workbook (admin only). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const session = await getSession();
  if (!session || !(await apiAllows("reports"))) return new NextResponse("Unauthorised", { status: 401 });
  const def = reportByKey((await params).key);
  if (!def) return new NextResponse("Unknown report", { status: 404 });
  const sp = req.nextUrl.searchParams;
  const { from, to } = validRange(sp.get("from") ?? undefined, sp.get("to") ?? undefined);
  const [rows, settings] = await Promise.all([def.run(from, to), getSettings()]);

  const wb = new ExcelJS.Workbook();
  wb.creator = settings.college_name || "Hostel";
  wb.created = new Date();
  const ws = wb.addWorksheet(def.title.slice(0, 31), { views: [{ state: "frozen", ySplit: 4 }] });
  const cols = await reportColumns(def);
  const n = cols.length;

  ws.mergeCells(1, 1, 1, n);
  ws.getCell(1, 1).value = `${settings.college_name || "Hostel"} · ${def.title}`;
  ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: "FF0D1B18" } };
  ws.mergeCells(2, 1, 2, n);
  ws.getCell(2, 1).value = def.range ? `Period: ${from} to ${to} · ${rows.length} rows` : `As of ${new Date().toLocaleString("en-IN")} · ${rows.length} rows`;
  ws.getCell(2, 1).font = { size: 10, color: { argb: "FF6A746F" } };

  const header = ws.getRow(4);
  cols.forEach((c, i) => {
    const cell = header.getCell(i + 1);
    cell.value = c.label;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF157256" } };
    cell.alignment = { vertical: "middle", horizontal: c.type && c.type !== "text" ? "right" : "left" };
    ws.getColumn(i + 1).width = c.width ?? (c.type === "datetime" ? 18 : c.type === "date" ? 13 : 12);
    if (FORMAT[c.type ?? "text"]) ws.getColumn(i + 1).numFmt = FORMAT[c.type!]!;
  });
  header.height = 20;

  rows.forEach((r, idx) => {
    const row = ws.getRow(5 + idx);
    cols.forEach((c, i) => (row.getCell(i + 1).value = toCell(r[c.key], c.type) as ExcelJS.CellValue));
    if (idx % 2 === 1) row.eachCell({ includeEmpty: true }, (cell) => (cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF5F3EE" } }));
  });

  const t = totals({ ...def, columns: cols }, rows);
  if (Object.keys(t).length && rows.length) {
    const row = ws.getRow(5 + rows.length);
    row.getCell(1).value = "Total";
    cols.forEach((c, i) => c.total && (row.getCell(i + 1).value = Number(t[c.key])));
    row.font = { bold: true };
    row.eachCell({ includeEmpty: true }, (cell) => (cell.border = { top: { style: "thin", color: { argb: "FF0D1B18" } } }));
  }
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: n } };

  const buf = await wb.xlsx.writeBuffer();
  await audit(session.uid, "export", "report", def.key, { from, to, rows: rows.length });
  const name = `${def.key}${def.range ? `_${from}_to_${to}` : `_${new Date().toISOString().slice(0, 10)}`}.xlsx`;
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
