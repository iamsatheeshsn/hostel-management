// Applies db/migrations/*.sql in order and records them in schema_migrations.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import { dbOptions, DB_TIME_ZONE } from "./config.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const { database: dbName, ...base } = { ...dbOptions(), multipleStatements: true };
if (!/^[A-Za-z0-9_]+$/.test(dbName)) throw new Error("Invalid database name");

const server = await mysql.createConnection(base);
await server.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
await server.end();

const conn = await mysql.createConnection({ ...base, database: dbName });
await conn.query(`SET time_zone = '${DB_TIME_ZONE}'`);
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
