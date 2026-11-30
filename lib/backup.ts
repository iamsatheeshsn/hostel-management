import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export const BACKUP_ROOT = path.resolve(process.cwd(), process.env.BACKUP_DIR || "./backups");
const UPLOADS = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "./storage/uploads");
const KEEP = Number(process.env.BACKUP_KEEP || 14);
export const BACKUP_NAME = /^\d{4}-\d{2}-\d{2}_\d{4}(-\d+)?$/;

async function dirSize(dir: string): Promise<number> {
  let total = 0;
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = path.join(dir, e.name);
    total += e.isDirectory() ? await dirSize(p) : (await stat(p)).size;
  }
  return total;
}

function dump(file: string) {
  return new Promise<void>((resolve, reject) => {
    const bin = process.env.MYSQLDUMP_PATH || "mysqldump";
    const args = [
      `--host=${process.env.DATABASE_HOST || "localhost"}`,
      `--port=${process.env.DATABASE_PORT || 3306}`,
      `--user=${process.env.DATABASE_USER || "root"}`,
      "--single-transaction",
      "--routines",
      "--default-character-set=utf8mb4",
      process.env.DATABASE_NAME || "hostel_management",
    ];
    // Password goes through the environment, never on the command line
    const child = spawn(bin, args, { env: { ...process.env, MYSQL_PWD: process.env.DATABASE_PASSWORD || "" } });
    const out = createWriteStream(file);
    let err = "";
    child.stdout.pipe(out);
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => reject(new Error(`Could not run mysqldump (${bin}): ${e.message}. Set MYSQLDUMP_PATH in .env.local.`)));
    child.on("close", (code) => {
      out.close();
      code === 0 ? resolve() : reject(new Error(`mysqldump failed: ${err.slice(0, 300) || `exit code ${code}`}`));
    });
  });
}

/** Database dump + copy of uploaded files into backups/<date_time>/. Keeps the newest BACKUP_KEEP backups. */
export async function runBackup(reason: "auto" | "manual") {
  const now = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  let name = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}_${p(now.getHours())}${p(now.getMinutes())}`;
  let dir = path.join(BACKUP_ROOT, name);
  for (let i = 2; await stat(dir).then(() => true, () => false); i++) dir = path.join(BACKUP_ROOT, (name = `${name.split("-").slice(0, 3).join("-")}-${i}`));
  await mkdir(dir, { recursive: true });
  const started = Date.now();
  try {
    await dump(path.join(dir, "database.sql"));
    await cp(UPLOADS, path.join(dir, "uploads"), { recursive: true }).catch(() => {});
    const size = await dirSize(dir);
    await writeFile(path.join(dir, "backup.json"), JSON.stringify({ name, reason, created: now.toISOString(), seconds: (Date.now() - started) / 1000, size }, null, 2));
  } catch (e) {
    await rm(dir, { recursive: true, force: true });
    throw e;
  }
  // Remove the oldest beyond the limit
  const all = (await listBackups()).slice(KEEP);
  for (const b of all) await rm(path.join(BACKUP_ROOT, b.name), { recursive: true, force: true });
  return name;
}

export type BackupInfo = { name: string; created: string; reason: string; size: number; dbSize: number };

export async function listBackups(): Promise<BackupInfo[]> {
  const entries = await readdir(BACKUP_ROOT, { withFileTypes: true }).catch(() => []);
  const list: BackupInfo[] = [];
  for (const e of entries) {
    if (!e.isDirectory() || !BACKUP_NAME.test(e.name)) continue;
    const dir = path.join(BACKUP_ROOT, e.name);
    const meta = await readFile(path.join(dir, "backup.json"), "utf8").then((t) => JSON.parse(t), () => null);
    if (!meta) continue;
    const db = await stat(path.join(dir, "database.sql")).catch(() => null);
    list.push({ name: e.name, created: meta.created, reason: meta.reason, size: meta.size, dbSize: db?.size ?? 0 });
  }
  return list.sort((a, b) => b.created.localeCompare(a.created));
}
