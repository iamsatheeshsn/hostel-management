// Demo leave data: pending requests, approved leave due today, students out now (one late), past trips,
// and matching in-app alerts for parents. Skips if leave requests already exist.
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

const [[{ n }]] = await conn.query("SELECT COUNT(*) AS n FROM leave_requests");
if (n > 0) {
  console.log("Leave demo skipped: requests already exist.");
  process.exit(0);
}

const pad = (x) => String(x).padStart(2, "0");
const at = (dayOffset, hh, mm = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(hh)}:${pad(mm)}:00`;
};
const hoursAgo = (h) => {
  const d = new Date(Date.now() - h * 3600_000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
};

const [students] = await conn.query(
  "SELECT s.id, s.full_name, s.user_id FROM students s JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL WHERE s.status = 'active' ORDER BY s.id"
);
const [[admin]] = await conn.query("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
const [[warden]] = await conn.query("SELECT id FROM users WHERE role = 'warden' ORDER BY id LIMIT 1");
const [meals] = await conn.query("SELECT code, TIME_FORMAT(start_time,'%H:%i') AS s FROM meal_types ORDER BY sort_order");
const pick = (i) => students[(i * 5 + 3) % students.length];

async function parentUser(studentId) {
  const [[p]] = await conn.query("SELECT p.user_id FROM parents p JOIN student_parents sp ON sp.parent_id = p.id WHERE sp.student_id = ? LIMIT 1", [studentId]);
  return p?.user_id ?? null;
}
async function alert(studentId, event, subject, body, createdAt, link = "/parent") {
  const uid = await parentUser(studentId);
  if (!uid) return;
  await conn.query(
    "INSERT INTO notifications (event, student_id, recipient_type, recipient_user_id, channel, subject, body, link, status, sent_at, created_at) VALUES (?, ?, 'parent', ?, 'inapp', ?, ?, ?, 'sent', ?, ?)",
    [event, studentId, uid, subject, body, link, createdAt, createdAt]
  );
}
async function excludeMeals(studentId, from, to) {
  for (let d = new Date(from.slice(0, 10)); d <= new Date(to.slice(0, 10)); d.setDate(d.getDate() + 1)) {
    const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    for (const m of meals) {
      const start = `${day} ${m.s}:00`;
      if (start >= from && start < to) {
        // Never cancel a meal the student already ate
        await conn.query(
          `INSERT INTO meal_availability (student_id, meal_date, meal_code, available, source)
           SELECT ?, ?, ?, 0, 'system' FROM DUAL
            WHERE NOT EXISTS (SELECT 1 FROM meal_servings WHERE student_id = ? AND meal_date = ? AND meal_code = ?)
           ON DUPLICATE KEY UPDATE available = 0, source = 'system'`,
          [studentId, day, m.code, studentId, day, m.code]
        );
      }
    }
  }
}
async function leave(s, type, from, to, reason, destination, status, extra = {}) {
  const [r] = await conn.query(
    `INSERT INTO leave_requests (student_id, leave_type, from_at, to_at, reason, destination, status, decided_by, decided_at, decision_note, parent_ack_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [s.id, type, from, to, reason, destination, status, status === "pending" ? null : admin.id, status === "pending" ? null : extra.decidedAt ?? hoursAgo(20),
      extra.note ?? null, extra.ack ?? null, extra.createdAt ?? hoursAgo(26)]
  );
  return r.insertId;
}
async function move(s, leaveId, dir, when, note = null) {
  await conn.query("INSERT INTO movements (student_id, leave_id, direction, moved_at, note, marked_by) VALUES (?, ?, ?, ?, ?, ?)", [s.id, leaveId, dir, when, note, warden?.id ?? admin.id]);
}

// Pending requests
const pend = [
  [pick(0), "home", at(2, 16), at(5, 18), "Sister's wedding", "Home, Thrissur"],
  [pick(1), "medical", at(1, 9), at(1, 17), "Dental appointment", "City hospital"],
  [pick(2), "home", at(3, 15), at(4, 20), "Grandmother unwell", "Home, Kottayam"],
];
for (const [s, type, f, t, reason, dest] of pend) {
  await leave(s, type, f, t, reason, dest, "pending", { createdAt: hoursAgo(3) });
  await alert(s.id, "leave_submitted", `${s.full_name} has requested leave`, `${s.full_name} has asked for leave from ${f.slice(0, 16)} to ${t.slice(0, 16)}. Reason: ${reason}`, hoursAgo(3), "/parent/leave");
}

// Approved, leaving later today (not yet checked out)
for (const [i, reason, dest] of [[3, "Weekend at home", "Home, Palakkad"], [4, "Cousin's engagement", "Home, Kollam"]]) {
  const s = pick(i);
  const f = at(0, 17, 30);
  const t = at(2, 19);
  const id = await leave(s, "home", f, t, reason, dest, "approved", { ack: hoursAgo(10) });
  await excludeMeals(s.id, f, t);
  await alert(s.id, "leave_approved", `Leave approved for ${s.full_name}`, `The hostel has approved ${s.full_name}'s leave. Meals during this time have been cancelled.`, hoursAgo(20), "/parent/leave");
}

// Out now: one on time, one late
{
  const s = pick(5);
  const f = at(-1, 14);
  const t = at(1, 20);
  const id = await leave(s, "home", f, t, "Festival at home", "Home, Kannur", "approved");
  await excludeMeals(s.id, f, t);
  await move(s, id, "out", at(-1, 14, 20));
  await conn.query("UPDATE students SET status = 'on_leave', out_since = ? WHERE id = ?", [at(-1, 14, 20), s.id]);
  await alert(s.id, "checked_out", `${s.full_name} left the hostel`, `${s.full_name} left the hostel on approved leave.`, at(-1, 14, 20));
}
{
  const s = pick(6);
  const f = at(-2, 10);
  const t = hoursAgo(3);
  const id = await leave(s, "outing", f, t, "Family function", "Ernakulam", "approved");
  await excludeMeals(s.id, f, t);
  await move(s, id, "out", at(-2, 10, 15));
  await conn.query("UPDATE students SET status = 'on_leave', out_since = ? WHERE id = ?", [at(-2, 10, 15), s.id]);
  await alert(s.id, "checked_out", `${s.full_name} left the hostel`, `${s.full_name} left the hostel on approved leave.`, at(-2, 10, 15));
}

// Past trips
for (let k = 0; k < 6; k++) {
  const s = pick(7 + k);
  const f = at(-14 + k * 2, 16);
  const t = at(-12 + k * 2, 19);
  const id = await leave(s, k % 3 === 0 ? "medical" : "home", f, t, ["Weekend at home", "Doctor visit", "Family function"][k % 3], "Home", "completed", { createdAt: at(-15 + k * 2, 20), decidedAt: at(-15 + k * 2, 21) });
  await move(s, id, "out", at(-14 + k * 2, 16, 25));
  await move(s, id, "in", at(-12 + k * 2, 18, 40));
  await alert(s.id, "checked_in", `${s.full_name} is back at the hostel`, `${s.full_name} returned to the hostel.`, at(-12 + k * 2, 18, 40));
}
// One rejected
{
  const s = pick(13);
  await leave(s, "outing", at(-3, 18), at(-3, 23), "Movie with friends", "Lulu Mall", "rejected", { note: "Exams the next morning", createdAt: at(-4, 19), decidedAt: at(-4, 21) });
}

console.log("Leave demo created: 3 pending, 2 leaving today, 2 out now (1 late), 6 past trips, 1 rejected.");
await conn.end();
