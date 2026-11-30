// Gives the demo accounts their photos from db/demo-photos/ (AI-generated faces, not real people):
//   students/<reg no>.jpg   → the student's photo
//   parents/<reg no>.jpg    → photo of that student's primary parent
//   staff/<email>.jpg       → photo of the staff account with that email
// Accounts that already have a photo are skipped unless you pass --force.
import path from "node:path";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { connect, storeFile, removeFile } from "./config.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
config({ path: path.join(root, ".env.local") });
const SRC = path.join(__dirname, "demo-photos");
const force = process.argv.includes("--force");

const conn = await connect();

const store = async (folder, file) => storeFile(folder, await readFile(file), "jpg", "image/jpeg");
const removeOld = (stored) => removeFile(stored);
const list = async (dir) => (await readdir(path.join(SRC, dir)).catch(() => [])).filter((f) => f.toLowerCase().endsWith(".jpg"));

const done = { students: 0, parents: 0, staff: 0, skipped: 0, missing: [] };

for (const f of await list("students")) {
  const reg = path.basename(f, ".jpg");
  const [[s]] = await conn.query("SELECT id, photo_path FROM students WHERE reg_no = ?", [reg]);
  if (!s) { done.missing.push(`student ${reg}`); continue; }
  if (s.photo_path && !force) { done.skipped++; continue; }
  const rel = await store("students", path.join(SRC, "students", f));
  await conn.query("UPDATE students SET photo_path = ? WHERE id = ?", [rel, s.id]);
  await removeOld(s.photo_path);
  done.students++;
}

for (const f of await list("parents")) {
  const reg = path.basename(f, ".jpg");
  const [[p]] = await conn.query(
    `SELECT u.id, u.photo_path FROM students s JOIN student_parents sp ON sp.student_id = s.id JOIN parents p ON p.id = sp.parent_id JOIN users u ON u.id = p.user_id
      WHERE s.reg_no = ? ORDER BY sp.is_primary DESC LIMIT 1`,
    [reg]
  );
  if (!p) { done.missing.push(`parent of ${reg}`); continue; }
  if (p.photo_path && !force) { done.skipped++; continue; }
  const rel = await store("users", path.join(SRC, "parents", f));
  await conn.query("UPDATE users SET photo_path = ?, photo_updated_at = NOW() WHERE id = ?", [rel, p.id]);
  await removeOld(p.photo_path);
  done.parents++;
}

for (const f of await list("staff")) {
  const email = path.basename(f, ".jpg");
  const [[u]] = await conn.query("SELECT id, photo_path FROM users WHERE email = ? AND role NOT IN ('student','parent')", [email]);
  if (!u) { done.missing.push(`staff ${email}`); continue; }
  if (u.photo_path && !force) { done.skipped++; continue; }
  const rel = await store("users", path.join(SRC, "staff", f));
  await conn.query("UPDATE users SET photo_path = ?, photo_updated_at = NOW() WHERE id = ?", [rel, u.id]);
  await removeOld(u.photo_path);
  done.staff++;
}

console.log(`Photos added: ${done.students} students, ${done.parents} parents, ${done.staff} staff.${done.skipped ? ` ${done.skipped} skipped (already had a photo; use --force to replace).` : ""}`);
if (done.missing.length) console.log("No account found for:", done.missing.join(", "));
await conn.end();
