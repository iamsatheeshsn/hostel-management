// Builds db/snapshot/: a SQLite copy of the local MySQL database (schema + all data) and the uploaded
// files it refers to, so the app can run without a database server (DATA_SNAPSHOT=1, e.g. on Vercel).
//   npm run db:snapshot
// Passwords are NOT copied: every password hash is replaced, and the app sets new ones from
// SEED_ADMIN_PASSWORD / SEED_DEMO_PASSWORD when it opens the snapshot. Phone bindings and the
// sign-in log are cleared.
import path from "node:path";
import { copyFile, mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { connect, dbOptions, ROOT } from "./config.mjs";

const OUT = path.join(ROOT, "db", "snapshot");
const FILE = path.join(OUT, "hostel.sqlite");
const UPLOADS = path.resolve(ROOT, process.env.UPLOAD_DIR || "./storage/uploads");
const SKIP_TABLES = new Set(["schema_migrations"]);
// Created but left empty (run markers and the sign-in log start fresh)
const EMPTY_TABLES = new Set(["job_runs", "login_history"]);

const my = await connect({ dateStrings: true, decimalNumbers: true });
const schema = dbOptions().database;

const q = async (sql, params = []) => (await my.query(sql, params))[0];
const ident = (s) => `"${s.replace(/"/g, '""')}"`;

// ---------- schema ----------
const tables = (await q("SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME", [schema]))
  .map((t) => t.name)
  .filter((t) => !SKIP_TABLES.has(t));
const columns = await q(
  `SELECT TABLE_NAME AS t, COLUMN_NAME AS c, DATA_TYPE AS type, IS_NULLABLE AS nullable, COLUMN_DEFAULT AS def, EXTRA AS extra,
          GENERATION_EXPRESSION AS gen, COLUMN_KEY AS ckey, ORDINAL_POSITION AS pos, NUMERIC_SCALE AS scale
     FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME, ORDINAL_POSITION`,
  [schema]
);
const stats = await q(
  `SELECT TABLE_NAME AS t, INDEX_NAME AS name, NON_UNIQUE AS nonUnique, COLUMN_NAME AS c, SEQ_IN_INDEX AS seq
     FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`,
  [schema]
);
const fks = await q(
  `SELECT k.TABLE_NAME AS t, k.CONSTRAINT_NAME AS name, k.COLUMN_NAME AS c, k.REFERENCED_TABLE_NAME AS rt, k.REFERENCED_COLUMN_NAME AS rc,
          r.DELETE_RULE AS onDelete, r.UPDATE_RULE AS onUpdate, k.ORDINAL_POSITION AS seq
     FROM information_schema.KEY_COLUMN_USAGE k
     JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME AND r.TABLE_NAME = k.TABLE_NAME
    WHERE k.TABLE_SCHEMA = ? AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME, k.CONSTRAINT_NAME, k.ORDINAL_POSITION`,
  [schema]
);

const INT = new Set(["tinyint", "smallint", "mediumint", "int", "bigint", "year", "bit"]);
const REAL = new Set(["decimal", "float", "double"]);
const sqlType = (t) => (INT.has(t) ? "INTEGER" : REAL.has(t) ? "REAL" : "TEXT");
const genExpr = (e) => e.replace(/`/g, '"').replace(/\bif\s*\(/gi, "iif(");
function defaultClause(col) {
  const d = col.def;
  if (d === null || d === "NULL") return "";
  if (/^current_timestamp/i.test(d)) return " DEFAULT (datetime('now','localtime'))";
  if (/^'.*'$/s.test(d) || /^-?\d+(\.\d+)?$/.test(d)) return ` DEFAULT ${d}`;
  return ` DEFAULT '${String(d).replace(/'/g, "''")}'`;
}

if (existsSync(OUT)) await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const lite = new DatabaseSync(FILE);
lite.exec("PRAGMA foreign_keys = OFF; PRAGMA journal_mode = DELETE;");

const triggers = [];
const generated = {};
for (const t of tables) {
  const cols = columns.filter((c) => c.t === t);
  const pk = cols.filter((c) => c.ckey === "PRI").map((c) => c.c);
  const lines = [];
  for (const c of cols) {
    const type = sqlType(c.type);
    if (/GENERATED/i.test(c.extra)) {
      (generated[t] ??= new Set()).add(c.c);
      const expr = type === "REAL" && c.scale != null ? `round(${genExpr(c.gen)}, ${c.scale})` : genExpr(c.gen);
      lines.push(`${ident(c.c)} ${type} GENERATED ALWAYS AS (${expr}) STORED`);
      continue;
    }
    if (pk.length === 1 && pk[0] === c.c && /auto_increment/i.test(c.extra)) {
      lines.push(`${ident(c.c)} INTEGER PRIMARY KEY AUTOINCREMENT`);
      continue;
    }
    let line = `${ident(c.c)} ${type}`;
    if (type === "TEXT") line += " COLLATE NOCASE"; // MySQL compares text without case
    if (c.nullable === "NO") line += " NOT NULL";
    line += defaultClause(c);
    lines.push(line);
    if (/on update current_timestamp/i.test(c.extra)) triggers.push({ t, c: c.c });
  }
  const autoPk = cols.some((c) => pk.length === 1 && pk[0] === c.c && /auto_increment/i.test(c.extra));
  if (pk.length && !autoPk) lines.push(`PRIMARY KEY (${pk.map(ident).join(", ")})`);
  const tableFks = fks.filter((f) => f.t === t && tables.includes(f.rt));
  for (const name of [...new Set(tableFks.map((f) => f.name))]) {
    const parts = tableFks.filter((f) => f.name === name).sort((a, b) => a.seq - b.seq);
    const rule = (r) => (r === "CASCADE" ? "CASCADE" : r === "SET NULL" ? "SET NULL" : "NO ACTION");
    lines.push(
      `FOREIGN KEY (${parts.map((p) => ident(p.c)).join(", ")}) REFERENCES ${ident(parts[0].rt)} (${parts.map((p) => ident(p.rc)).join(", ")}) ON DELETE ${rule(parts[0].onDelete)} ON UPDATE ${rule(parts[0].onUpdate)}`
    );
  }
  lite.exec(`CREATE TABLE ${ident(t)} (\n  ${lines.join(",\n  ")}\n)`);

  // Indexes (unique ones keep their MySQL names, so duplicate-key errors can name them)
  const idx = stats.filter((s) => s.t === t && s.name !== "PRIMARY");
  for (const name of [...new Set(idx.map((s) => s.name))]) {
    const parts = idx.filter((s) => s.name === name).sort((a, b) => a.seq - b.seq);
    lite.exec(`CREATE ${parts[0].nonUnique ? "" : "UNIQUE "}INDEX ${ident(name)} ON ${ident(t)} (${parts.map((p) => ident(p.c)).join(", ")})`);
  }
}
// ON UPDATE CURRENT_TIMESTAMP columns are kept fresh by triggers
for (const { t, c } of triggers) {
  lite.exec(
    `CREATE TRIGGER ${ident(`${t}_${c}_touch`)} AFTER UPDATE ON ${ident(t)} FOR EACH ROW WHEN NEW.${ident(c)} IS OLD.${ident(c)}
     BEGIN UPDATE ${ident(t)} SET ${ident(c)} = datetime('now','localtime') WHERE rowid = NEW.rowid; END`
  );
}

// ---------- data ----------
const files = new Set();
let rowCount = 0;
lite.exec("BEGIN");
for (const t of tables) {
  const gen = generated[t] ?? new Set();
  const cols = columns.filter((c) => c.t === t && !gen.has(c.c)).map((c) => c.c);
  const rows = EMPTY_TABLES.has(t) ? [] : await q(`SELECT * FROM \`${t}\``);
  if (!rows.length) continue;
  const stmt = lite.prepare(`INSERT INTO ${ident(t)} (${cols.map(ident).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`);
  for (const r of rows) {
    if (t === "users") r.password_hash = "!snapshot"; // replaced at start-up; local hashes never leave this PC
    if (t === "students") r.device_id = null;
    for (const k of ["photo_path", "file_path"]) if (typeof r[k] === "string" && r[k] && !/^https?:/.test(r[k])) files.add(r[k]);
    stmt.run(...cols.map((c) => (r[c] === undefined ? null : r[c])));
    rowCount++;
  }
}
lite.exec("COMMIT");

// Check the copy before writing anything else
const fkProblems = lite.prepare("PRAGMA foreign_key_check").all();
if (fkProblems.length) console.warn(`Warning: ${fkProblems.length} rows point to missing records`, fkProblems.slice(0, 5));
lite.exec("VACUUM");
lite.close();

// ---------- files ----------
let copied = 0;
const missing = [];
for (const rel of files) {
  const src = path.resolve(UPLOADS, rel);
  if (!src.startsWith(UPLOADS + path.sep) || !existsSync(src)) {
    missing.push(rel);
    continue;
  }
  const dest = path.join(OUT, "uploads", rel);
  await mkdir(path.dirname(dest), { recursive: true });
  await copyFile(src, dest);
  copied++;
}
await my.end();
console.log(`Snapshot written to db/snapshot: ${tables.length} tables, ${rowCount} rows, ${copied} files.`);
if (missing.length) console.log(`${missing.length} files referenced in the database were not found locally.`);
