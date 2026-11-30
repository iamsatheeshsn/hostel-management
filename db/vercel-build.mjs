// Build command on Vercel (package.json "vercel-build"): prepares the database, then builds the app.
//  1. applies the SQL migrations
//  2. creates the admin account (SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD) if it doesn't exist
//  3. when DEMO_DATA=1, loads the demo data once (each step skips data that is already there)
//  4. runs next build in the hostel's time zone
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env, TZ: process.env.APP_TIMEZONE || "Asia/Kolkata" };

function run(label, cmd, args) {
  console.log(`\n▶ ${label}`);
  const r = spawnSync(cmd, args, { cwd: root, env, stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) {
    console.error(`✖ ${label} failed`);
    process.exit(r.status ?? 1);
  }
}

const SNAPSHOT = process.env.DATA_SNAPSHOT === "1";
const missing = ["AUTH_SECRET", "QR_MASTER_KEY", "SEED_ADMIN_PASSWORD"].filter((k) => !process.env[k]);
if ((SNAPSHOT || process.env.DEMO_DATA === "1") && !process.env.SEED_DEMO_PASSWORD) missing.push("SEED_DEMO_PASSWORD");
if (missing.length) {
  console.error(`✖ Add these in Vercel → Project → Settings → Environment Variables, then redeploy: ${missing.join(", ")}`);
  process.exit(1);
}

if (SNAPSHOT) {
  // No database server: the app runs on the bundled copy in db/snapshot (see lib/snapshot-db.ts)
  const { DatabaseSync } = await import("node:sqlite");
  const d = new DatabaseSync(path.join(root, "db", "snapshot", "hostel.sqlite"), { readOnly: true });
  const v = d.prepare("SELECT sqlite_version() AS v").get().v;
  const n = d.prepare("SELECT COUNT(*) AS n FROM students").get().n;
  d.close();
  console.log(`
▶ Using the bundled data snapshot (SQLite ${v}, ${n} students); no database steps`);
  run("Next.js build", "npx", ["next", "build"]);
  process.exit(0);
}

run("Database migrations", "node", ["db/migrate.mjs"]);
if (process.env.DEMO_DATA === "1") {
  run("Admin and demo hostel", "node", ["db/seed.mjs", "--demo"]);
  run("Demo meals", "node", ["db/seed-meals.mjs"]);
  run("Demo inventory and waste", "node", ["db/seed-inventory.mjs"]);
  run("Demo leave", "node", ["db/seed-leave.mjs"]);
  run("Demo assets and complaints", "node", ["db/seed-assets.mjs"]);
  run("Demo photos", "node", ["db/seed-photos.mjs"]);
} else {
  run("Admin account", "node", ["db/seed.mjs"]);
}
run("Next.js build", "npx", ["next", "build"]);
