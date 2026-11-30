// Shared settings for the db/ scripts: .env.local, time zone, database connection and file storage.
// Keep the connection rules in sync with lib/db-config.ts.
import path from "node:path";
import crypto from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import mysql from "mysql2/promise";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.join(__dirname, "..");
export const ENV_PATH = path.join(ROOT, ".env.local");
config({ path: ENV_PATH });

// Dates in the scripts follow the hostel's time zone, wherever they run
process.env.TZ = process.env.APP_TIMEZONE || "Asia/Kolkata";
export const DB_TIME_ZONE = (process.env.DB_TIME_ZONE || "+05:30").replace(/[^0-9:+-]/g, "");

export function dbOptions() {
  const env = process.env;
  let host, port, user, password, database;
  if (env.DATABASE_URL) {
    const u = new URL(env.DATABASE_URL);
    host = u.hostname;
    port = Number(u.port || 3306);
    user = decodeURIComponent(u.username);
    password = decodeURIComponent(u.password);
    database = u.pathname.replace(/^\//, "") || env.DATABASE_NAME || "hostel_management";
  } else {
    host = env.DATABASE_HOST || env.TIDB_HOST || "localhost";
    port = Number(env.DATABASE_PORT || env.TIDB_PORT || 3306);
    user = env.DATABASE_USER || env.TIDB_USER || "root";
    password = env.DATABASE_PASSWORD ?? env.TIDB_PASSWORD ?? "";
    database = env.DATABASE_NAME || env.TIDB_DATABASE || "hostel_management";
  }
  const ssl = env.DATABASE_SSL === "1" || /tidbcloud\.com$/i.test(host);
  return { host, port, user, password, database, ...(ssl ? { ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true } } : {}) };
}

/** Opens a connection to the app's database, in the hostel's time zone. */
export async function connect(extra = {}) {
  const conn = await mysql.createConnection({ ...dbOptions(), ...extra });
  await conn.query(`SET time_zone = '${DB_TIME_ZONE}'`);
  return conn;
}

const UPLOADS = path.resolve(ROOT, process.env.UPLOAD_DIR || "./storage/uploads");

/**
 * Stores a file the way the app does: in Vercel Blob when BLOB_READ_WRITE_TOKEN is set (the stored
 * path is then the file's URL), otherwise under storage/uploads. Returns what goes in the database.
 */
export async function storeFile(folder, data, ext, contentType) {
  const now = new Date();
  const rel = path.posix.join(folder, String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"), `${crypto.randomUUID()}.${ext}`);
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import("@vercel/blob");
    const blob = await put(rel, data, { access: "public", contentType, addRandomSuffix: false });
    return blob.url;
  }
  const abs = path.join(UPLOADS, rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, data);
  return rel;
}

/** Removes a stored file (Blob URL or local path); missing files are ignored. */
export async function removeFile(stored) {
  if (!stored) return;
  if (/^https?:\/\//.test(stored)) {
    if (!process.env.BLOB_READ_WRITE_TOKEN) return;
    const { del } = await import("@vercel/blob");
    await del(stored).catch(() => {});
    return;
  }
  const abs = path.resolve(UPLOADS, stored);
  if (!abs.startsWith(UPLOADS + path.sep)) return;
  const { unlink } = await import("node:fs/promises");
  await unlink(abs).catch(() => {});
}
