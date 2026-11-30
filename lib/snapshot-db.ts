/**
 * "Snapshot" data mode (DATA_SNAPSHOT=1): the app runs on a SQLite copy of the database that ships
 * with the code (db/snapshot/, made by `npm run db:snapshot`), so no database server is needed.
 *
 * - The bundled file is copied to the server's temp folder and opened there; changes made on the
 *   site are kept only until that server instance is recycled (a demo, not a system of record).
 * - Passwords: every account gets SEED_ADMIN_PASSWORD (admins) or SEED_DEMO_PASSWORD (everyone else).
 * - The app's MySQL statements are translated to SQLite on the fly, and results are returned in the
 *   same shape as mysql2, so the rest of the app works unchanged.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcryptjs";
import type { DatabaseSync, StatementSync } from "node:sqlite";

export const SNAPSHOT = process.env.DATA_SNAPSHOT === "1";
export const SNAPSHOT_DIR = path.join(process.cwd(), "db", "snapshot");

type Value = string | number | bigint | null | Uint8Array;
type Header = { affectedRows: number; insertId: number; changedRows: number; warningStatus: number; fieldCount: number; info: string; serverStatus: number };

let db: DatabaseSync | null = null;
const uniqueKeys = new Map<string, string>(); // "table.col1,col2" -> MySQL index name

// ---------- dates (local time; the server's TZ is set to the hostel's time zone) ----------
const p2 = (n: number) => String(n).padStart(2, "0");
const fmtDate = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const fmtDateTime = (d: Date) => `${fmtDate(d)} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
function parseLocal(v: unknown): Date | null {
  if (v === null || v === undefined || v === "") return null;
  const s = String(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  const t = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (t) return new Date(1970, 0, 1, +t[1], +t[2], +(t[3] ?? 0));
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function mysqlFormat(v: unknown, fmt: unknown) {
  const d = parseLocal(v);
  if (!d || typeof fmt !== "string") return null;
  return fmt.replace(/%([a-zA-Z%])/g, (_, c: string) => {
    switch (c) {
      case "Y": return String(d.getFullYear());
      case "y": return p2(d.getFullYear() % 100);
      case "m": return p2(d.getMonth() + 1);
      case "c": return String(d.getMonth() + 1);
      case "d": return p2(d.getDate());
      case "e": return String(d.getDate());
      case "H": return p2(d.getHours());
      case "k": return String(d.getHours());
      case "h": case "I": return p2(d.getHours() % 12 || 12);
      case "l": return String(d.getHours() % 12 || 12);
      case "i": return p2(d.getMinutes());
      case "s": case "S": return p2(d.getSeconds());
      case "p": return d.getHours() < 12 ? "AM" : "PM";
      case "M": return MONTHS[d.getMonth()];
      case "b": return MONTHS[d.getMonth()].slice(0, 3);
      case "W": return DAYS[d.getDay()];
      case "a": return DAYS[d.getDay()].slice(0, 3);
      case "%": return "%";
      default: return c;
    }
  });
}
function addInterval(base: unknown, n: unknown, unit: unknown, sign: unknown) {
  const d = parseLocal(base);
  if (!d || n === null) return null;
  const amount = Number(n) * Number(sign);
  const u = String(unit).toUpperCase();
  if (u === "SECOND") d.setSeconds(d.getSeconds() + amount);
  else if (u === "MINUTE") d.setMinutes(d.getMinutes() + amount);
  else if (u === "HOUR") d.setHours(d.getHours() + amount);
  else if (u === "DAY") d.setDate(d.getDate() + amount);
  else if (u === "WEEK") d.setDate(d.getDate() + 7 * amount);
  else if (u === "MONTH") d.setMonth(d.getMonth() + amount);
  else if (u === "YEAR") d.setFullYear(d.getFullYear() + amount);
  const dateOnly = String(base).length === 10 && ["DAY", "WEEK", "MONTH", "YEAR"].includes(u);
  return dateOnly ? fmtDate(d) : fmtDateTime(d);
}
function timestampDiff(unit: unknown, a: unknown, b: unknown) {
  const x = parseLocal(a);
  const y = parseLocal(b);
  if (!x || !y) return null;
  const ms = y.getTime() - x.getTime();
  const per: Record<string, number> = { SECOND: 1e3, MINUTE: 6e4, HOUR: 36e5, DAY: 864e5, WEEK: 6048e5 };
  const u = String(unit).toUpperCase();
  if (per[u]) return Math.trunc(ms / per[u]);
  if (u === "MONTH") return (y.getFullYear() - x.getFullYear()) * 12 + (y.getMonth() - x.getMonth());
  if (u === "YEAR") return y.getFullYear() - x.getFullYear();
  return null;
}

// ---------- SQL translation (MySQL -> SQLite) ----------
/** Applies `fn` to the parts of `sql` outside quoted strings. */
function outsideQuotes(sql: string, fn: (part: string) => string) {
  let out = "";
  let i = 0;
  while (i < sql.length) {
    const q = sql.slice(i).search(/['"`]/);
    if (q < 0) {
      out += fn(sql.slice(i));
      break;
    }
    out += fn(sql.slice(i, i + q));
    const start = i + q;
    const quote = sql[start];
    let j = start + 1;
    while (j < sql.length) {
      if (sql[j] === "\\" && quote !== "`") j += 2;
      else if (sql[j] === quote && sql[j + 1] === quote) j += 2;
      else if (sql[j] === quote) break;
      else j++;
    }
    out += sql.slice(start, j + 1);
    i = j + 1;
  }
  return out;
}
/** Index of the parenthesis closing the one at `open` (quotes respected). */
function closingParen(s: string, open: number) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (c === "'" || c === '"' || c === "`") {
      i++;
      while (i < s.length && !(s[i] === c && s[i + 1] !== c)) i += s[i] === c ? 2 : 1;
    } else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return i;
  }
  return -1;
}
/** Splits `s` at a top-level keyword (outside parentheses and quotes). */
function splitTop(s: string, re: RegExp): [string, string] | null {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "'" || c === '"' || c === "`") {
      i++;
      while (i < s.length && !(s[i] === c && s[i + 1] !== c)) i += s[i] === c ? 2 : 1;
      continue;
    }
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (depth === 0) {
      const m = re.exec(s.slice(i));
      if (m && m.index === 0) return [s.slice(0, i), s.slice(i + m[0].length)];
    }
  }
  return null;
}
/** Rewrites FUNC( ... ) calls innermost-first with `fn(inner)`. */
function rewriteCalls(sql: string, name: RegExp, fn: (inner: string) => string | null) {
  let s = sql;
  for (let guard = 0; guard < 50; guard++) {
    let found = -1;
    let m: RegExpExecArray | null;
    // Case-sensitive on purpose: the app writes these in capitals, the rewrites are lower case
    const re = new RegExp(name.source, "g");
    while ((m = re.exec(s))) found = m.index; // last match = innermost for nested calls
    if (found < 0) break;
    const open = s.indexOf("(", found);
    const close = closingParen(s, open);
    if (close < 0) break;
    const replaced = fn(s.slice(open + 1, close));
    if (replaced === null) break;
    s = s.slice(0, found) + replaced + s.slice(close + 1);
  }
  return s;
}

const translated = new Map<string, string>();
export function translateSql(sql: string): string {
  const hit = translated.get(sql);
  if (hit) return hit;
  let s = sql;
  // GROUP_CONCAT(expr ORDER BY x SEPARATOR ', ') -> group_concat(expr, ', ' ORDER BY x)
  s = rewriteCalls(s, /\bGROUP_CONCAT\s*\(/, (inner) => {
    let body = inner;
    let sep = "','";
    const bySep = splitTop(body, /\s+SEPARATOR\s+/i);
    if (bySep) [body, sep] = [bySep[0], bySep[1].trim()];
    const byOrder = splitTop(body, /\s+ORDER\s+BY\s+/i);
    return byOrder ? `group_concat(${byOrder[0]}, ${sep} ORDER BY ${byOrder[1]})` : `group_concat(${body}, ${sep})`;
  });
  // TRIM(TRAILING 'x' FROM expr) -> rtrim(expr, 'x'); same for LEADING / BOTH
  s = rewriteCalls(s, /\bTRIM\s*\(\s*(?:TRAILING|LEADING|BOTH)\b/, (inner) => {
    const m = /^\s*(TRAILING|LEADING|BOTH)\s+('(?:[^']|'')*')\s+FROM\s+([\s\S]*)$/i.exec(inner);
    if (!m) return null;
    const f = m[1].toUpperCase() === "TRAILING" ? "rtrim" : m[1].toUpperCase() === "LEADING" ? "ltrim" : "trim";
    return `${f}(${m[3]}, ${m[2]})`;
  });
  s = outsideQuotes(s, (part) =>
    part
      .replace(/\bINSERT\s+IGNORE\b/gi, "INSERT OR IGNORE")
      .replace(/\s+FOR\s+UPDATE\b/gi, "")
      .replace(/\s+FROM\s+DUAL\b/gi, "")
      .replace(/\bON\s+DUPLICATE\s+KEY\s+UPDATE\b/gi, "ON CONFLICT DO UPDATE SET")
      .replace(/(CURDATE\(\)|NOW\(\)|[\w.`]+)\s*([+-])\s*INTERVAL\s+(\?|\d+)\s+(SECOND|MINUTE|HOUR|DAY|WEEK|MONTH|YEAR)\b/gi, (_, base, sign, n, unit) => `DATE_ADD_I(${base}, ${n}, '${unit.toUpperCase()}', ${sign === "-" ? -1 : 1})`)
      .replace(/\bTIMESTAMPDIFF\s*\(\s*(\w+)\s*,/gi, "TIMESTAMPDIFF('$1',")
      .replace(/\bIF\s*\(/gi, "iif(")
      .replace(/\bLEFT\s*\(/gi, "LEFT_FN(")
      .replace(/\bGREATEST\s*\(/gi, "max(")
      .replace(/\bLEAST\s*\(/gi, "min(")
      .replace(/\bAS\s+CHAR(\s*\(\d+\))?\s*\)/gi, "AS TEXT)")
      .replace(/\bAS\s+(UNSIGNED|SIGNED)(\s+INTEGER)?\s*\)/gi, "AS INTEGER)")
      .replace(/\bAS\s+DECIMAL\s*(\([^)]*\))?\s*\)/gi, "AS REAL)")
      // MySQL's / always gives a decimal result; SQLite divides integers as integers
      .replace(/(\S)\s+\/\s+(?=\S)/g, "$1 * 1.0 / ")
  );
  // In ON CONFLICT ... SET, VALUES(col) means the value that was being inserted
  const at = s.search(/ON CONFLICT DO UPDATE SET/i);
  if (at >= 0) s = s.slice(0, at) + s.slice(at).replace(/\bVALUES\s*\(\s*(`?\w+`?)\s*\)/gi, "excluded.$1");
  if (translated.size > 2000) translated.clear();
  translated.set(sql, s);
  return s;
}

// ---------- parameters (mysql2-style expansion of arrays) ----------
function toValue(v: unknown): Value {
  if (v === undefined || v === null) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof Date) return fmtDateTime(v);
  if (typeof v === "number" || typeof v === "string" || typeof v === "bigint") return v;
  if (v instanceof Uint8Array) return v;
  return JSON.stringify(v);
}
function expand(sql: string, params: unknown[]): [string, Value[]] {
  if (!params.length) return [sql, []];
  const flat: Value[] = [];
  let i = 0;
  const text = outsideQuotes(sql, (part) =>
    part.replace(/\?/g, () => {
      const v = params[i++];
      if (Array.isArray(v)) {
        if (!v.length) return "NULL";
        if (Array.isArray(v[0])) {
          return (v as unknown[][]).map((row) => `(${row.map((x) => (flat.push(toValue(x)), "?")).join(", ")})`).join(", ");
        }
        return v.map((x) => (flat.push(toValue(x)), "?")).join(", ");
      }
      flat.push(toValue(v));
      return "?";
    })
  );
  return [text, flat];
}

// ---------- opening the database ----------
function sqlite(): typeof import("node:sqlite") {
  // Loaded at run time so bundlers leave the built-in module alone
  return (process as unknown as { getBuiltinModule: (id: string) => typeof import("node:sqlite") }).getBuiltinModule("node:sqlite");
}
function open(): DatabaseSync {
  if (db) return db;
  const src = path.join(SNAPSHOT_DIR, "hostel.sqlite");
  const st = fs.statSync(src);
  const dir = path.join(os.tmpdir(), "hms-snapshot");
  fs.mkdirSync(dir, { recursive: true });
  // A new snapshot (different size or date) gets a fresh working copy
  const file = path.join(dir, `hostel-${st.size}-${Math.round(st.mtimeMs)}.sqlite`);
  const fresh = !fs.existsSync(file);
  if (fresh) fs.copyFileSync(src, file);
  const { DatabaseSync } = sqlite();
  const d = new DatabaseSync(file);
  d.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");

  d.function("NOW", { deterministic: false }, () => fmtDateTime(new Date()));
  d.function("CURDATE", { deterministic: false }, () => fmtDate(new Date()));
  d.function("UNIX_TIMESTAMP", { varargs: true, deterministic: false }, (...a: unknown[]) => {
    if (!a.length) return Math.floor(Date.now() / 1000);
    const x = parseLocal(a[0]);
    return x ? Math.floor(x.getTime() / 1000) : null;
  });
  d.function("DATE_ADD_I", (b: unknown, n: unknown, u: unknown, sg: unknown) => addInterval(b, n, u, sg) as Value);
  d.function("DATE_FORMAT", (v: unknown, f: unknown) => mysqlFormat(v, f) as Value);
  d.function("TIME_FORMAT", (v: unknown, f: unknown) => mysqlFormat(v, f) as Value);
  d.function("TIMESTAMPDIFF", (u: unknown, a: unknown, b: unknown) => timestampDiff(u, a, b) as Value);
  d.function("FIELD", { varargs: true }, (...a: unknown[]) => {
    const i = a.slice(1).findIndex((x) => x !== null && String(x) === String(a[0]));
    return a[0] === null ? 0 : i + 1;
  });
  d.function("LEFT_FN", (s: unknown, n: unknown) => (s === null ? null : String(s).slice(0, Math.max(0, Number(n)))));
  // MySQL CONCAT is NULL when any part is NULL
  d.function("CONCAT", { varargs: true }, (...a: unknown[]) => (a.some((x) => x === null) ? null : a.map(String).join("")));

  if (fresh) {
    // New passwords for this copy (the snapshot holds no real password hashes)
    // Trimmed: a pasted value can pick up a stray space or line break
    const admin = process.env.SEED_ADMIN_PASSWORD?.trim();
    const demo = process.env.SEED_DEMO_PASSWORD?.trim();
    if (admin) d.prepare("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE role = 'admin'").run(bcrypt.hashSync(admin, 10));
    if (demo) d.prepare("UPDATE users SET password_hash = ?, must_change_password = 0 WHERE role <> 'admin'").run(bcrypt.hashSync(demo, 10));
    // Only whether each password is set (never the values), so sign-in problems can be told apart in the logs
    console.log(`[snapshot] working copy ready; passwords from environment: admin ${admin ? "set" : "MISSING"}, demo ${demo ? "set" : "MISSING"}`);
  }

  // Unique indexes by columns, so duplicate errors can name the MySQL key (see isDuplicate)
  for (const { name, tbl } of d.prepare("SELECT name, tbl_name AS tbl FROM sqlite_master WHERE type = 'index' AND sql LIKE 'CREATE UNIQUE%'").all() as { name: string; tbl: string }[]) {
    const cols = (d.prepare(`PRAGMA index_info("${name.replace(/"/g, '""')}")`).all() as { name: string }[]).map((c) => c.name);
    uniqueKeys.set(`${tbl}.${cols.join(",")}`, name);
  }
  db = d;
  return d;
}

const statements = new Map<string, StatementSync>();
function statement(d: DatabaseSync, text: string) {
  let st = statements.get(text);
  if (!st) {
    if (statements.size > 1000) statements.clear();
    st = d.prepare(text);
    statements.set(text, st);
  }
  return st;
}

function mapError(err: unknown): unknown {
  const e = err as { message?: string; errcode?: number };
  const msg = e?.message ?? "";
  const unique = /UNIQUE constraint failed: (.+)$/.exec(msg);
  if (unique) {
    const parts = unique[1].split(",").map((x) => x.trim());
    const table = parts[0].split(".")[0];
    const key = uniqueKeys.get(`${table}.${parts.map((x) => x.split(".")[1]).join(",")}`) ?? "PRIMARY";
    return Object.assign(new Error(`Duplicate entry for key '${key}'`), { code: "ER_DUP_ENTRY", errno: 1062, sqlMessage: `Duplicate entry for key '${key}'` });
  }
  if (/FOREIGN KEY constraint failed/.test(msg)) {
    return Object.assign(new Error("Cannot delete or update: the record is used elsewhere"), { code: "ER_ROW_IS_REFERENCED_2", errno: 1451, sqlMessage: msg });
  }
  return err;
}

function run(sql: string, params: unknown[] = []): Record<string, unknown>[] | Header {
  const d = open();
  const [text, flat] = expand(translateSql(sql), params);
  try {
    const st = statement(d, text);
    if (/^\s*(SELECT|WITH|PRAGMA|\()/i.test(text)) return st.all(...flat).map((r) => ({ ...r }));
    const info = st.run(...flat);
    const changes = Number(info.changes);
    const last = Number(info.lastInsertRowid);
    const insertId = /^\s*INSERT/i.test(text) && changes > 0 && !/ON CONFLICT/i.test(text) ? last - changes + 1 : /^\s*INSERT/i.test(text) ? last : 0;
    return { affectedRows: changes, insertId, changedRows: changes, warningStatus: 0, fieldCount: 0, info: "", serverStatus: 0 };
  } catch (err) {
    throw mapError(err);
  }
}

// ---------- a mysql2-like pool ----------
let queue: Promise<void> = Promise.resolve();
/** Transactions run one at a time (SQLite has one writer). */
function lock(): Promise<() => void> {
  let release!: () => void;
  const next = new Promise<void>((r) => (release = r));
  const ready = queue.then(() => release);
  queue = queue.then(() => next);
  return ready;
}

export function snapshotPool() {
  const conn = {
    query: async (sql: string, params?: unknown[]) => [run(sql, params ?? []), []] as const,
    execute: async (sql: string, params?: unknown[]) => [run(sql, params ?? []), []] as const,
  };
  return {
    ...conn,
    async getConnection() {
      const release = await lock();
      return {
        ...conn,
        beginTransaction: async () => open().exec("BEGIN"),
        commit: async () => open().exec("COMMIT"),
        rollback: async () => {
          try {
            open().exec("ROLLBACK");
          } catch {
            /* nothing to roll back */
          }
        },
        release,
      };
    },
  };
}

/** Where an uploaded file of the snapshot lives (bundled copies are read-only). */
export const snapshotUploadsDir = () => path.join(SNAPSHOT_DIR, "uploads");
