// Demo meal history: bookings and servings for the past 7 days and today (meals already finished or in progress).
// Leaves tonight's round empty so the warden flow can be tried. Safe to re-run: it skips days that already have data.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import mysql from "mysql2/promise";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(__dirname, "..", ".env.local") });

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST || "localhost",
  port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.DATABASE_USER || "root",
  password: process.env.DATABASE_PASSWORD || "",
  database: process.env.DATABASE_NAME || "hostel_management",
  dateStrings: true,
});

const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
// deterministic pseudo-random so re-runs look the same
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const [meals] = await conn.query("SELECT code, TIME_FORMAT(start_time,'%H:%i') AS s, TIME_FORMAT(end_time,'%H:%i') AS e FROM meal_types ORDER BY sort_order");
const [students] = await conn.query(
  `SELECT s.id, ra.room_id FROM students s JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL WHERE s.status = 'active'`
);
const [[warden]] = await conn.query("SELECT id FROM users WHERE role = 'warden' ORDER BY id LIMIT 1");
const [[canteen]] = await conn.query("SELECT id FROM users WHERE role = 'canteen' ORDER BY id LIMIT 1");

const now = new Date();
let days = 0;
for (let back = 7; back >= 0; back--) {
  const d = new Date(now);
  d.setDate(d.getDate() - back);
  const date = ymd(d);
  const [[exists]] = await conn.query("SELECT COUNT(*) AS n FROM meal_availability WHERE meal_date = ?", [date]);
  if (exists.n > 0) continue;
  const night = new Date(d);
  night.setDate(night.getDate() - 1);

  for (const s of students) {
    const away = rand() < 0.06; // student away for the whole day
    await conn.query(
      "INSERT IGNORE INTO room_presence (student_id, round_date, room_id, status, marked_by, marked_at) VALUES (?, ?, ?, ?, ?, ?)",
      [s.id, ymd(night), s.room_id, away ? "absent" : "present", warden?.id ?? null, `${ymd(night)} 21:${pad(10 + Math.floor(rand() * 40))}:00`]
    );
    for (const m of meals) {
      const available = !away && rand() > (m.code === "snacks" ? 0.2 : 0.08);
      await conn.query(
        "INSERT INTO meal_availability (student_id, meal_date, meal_code, available, source, marked_by) VALUES (?, ?, ?, ?, 'warden', ?)",
        [s.id, date, m.code, available ? 1 : 0, warden?.id ?? null]
      );
      const finishedOrLive = back > 0 || hhmm(now) >= m.s;
      if (!finishedOrLive) continue;
      const eats = available ? rand() > 0.07 : rand() < 0.03;
      if (!eats) continue;
      const [sh, sm] = m.s.split(":").map(Number);
      const minutes = sh * 60 + sm + Math.floor(rand() * 70);
      const servedAt = `${date} ${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}:00`;
      if (back === 0 && servedAt.slice(11, 16) > hhmm(now)) continue;
      await conn.query(
        "INSERT IGNORE INTO meal_servings (student_id, meal_date, meal_code, served_at, served_by, method, planned, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [s.id, date, m.code, servedAt, canteen?.id ?? null, rand() < 0.04 ? "manual" : "qr", available ? 1 : 0, available ? null : "extra"]
      );
    }
  }
  days++;
}
console.log(days ? `Meal history created for ${days} day(s).` : "Meal history already present.");
await conn.end();
