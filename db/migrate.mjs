// Applies db/migrations/*.sql in order and records them in schema_migrations.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import mysql from "mysql2/promise";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(__dirname, "..", ".env.local") });

const dbName = process.env.DATABASE_NAME || "hostel_management";
if (!/^[A-Za-z0-9_]+$/.test(dbName)) throw new Error("Invalid DATABASE_NAME");

const base = {
  host: process.env.DATABASE_HOST || "localhost",
  port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.DATABASE_USER || "root",
  password: process.env.DATABASE_PASSWORD || "",
  multipleStatements: true,
};

const server = await mysql.createConnection(base);
await server.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
await server.end();

const conn = await mysql.createConnection({ ...base, database: dbName });
await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
  name VARCHAR(190) PRIMARY KEY,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
)`);

const [rows] = await conn.query("SELECT name FROM schema_migrations");
const applied = new Set(rows.map((r) => r.name));
const dir = path.join(__dirname, "migrations");
const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();

let count = 0;
for (const file of files) {
  if (applied.has(file)) continue;
  const sql = await readFile(path.join(dir, file), "utf8");
  process.stdout.write(`Applying ${file} ... `);
  await conn.query(sql);
  await conn.query("INSERT INTO schema_migrations (name) VALUES (?)", [file]);
  console.log("done");
  count++;
}
console.log(count ? `${count} migration(s) applied.` : "Database is up to date.");
await conn.end();
