// Seeds the first admin account. With --demo, also seeds sample blocks, rooms,
// staff, students and parents so the UI can be explored.
import { readFile, appendFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, "..", ".env.local");
config({ path: envPath });

const demo = process.argv.includes("--demo");
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST || "localhost",
  port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.DATABASE_USER || "root",
  password: process.env.DATABASE_PASSWORD || "",
  database: process.env.DATABASE_NAME || "hostel_management",
});

const hash = (pw) => bcrypt.hash(pw, 10);
const salt = () => crypto.randomBytes(16).toString("hex");

// ---- admin ----
const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@hostel.local";
const adminPassword = process.env.SEED_ADMIN_PASSWORD;
if (!adminPassword) throw new Error("Set SEED_ADMIN_PASSWORD in .env.local");
const [[existingAdmin]] = await conn.query("SELECT id FROM users WHERE email = ?", [adminEmail]);
if (!existingAdmin) {
  await conn.query(
    "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')",
    ["Hostel Admin", adminEmail, await hash(adminPassword)]
  );
  console.log(`Admin created: ${adminEmail} (password in .env.local)`);
} else {
  console.log("Admin already exists.");
}

if (!demo) {
  await conn.end();
  process.exit(0);
}

const [[{ n: blockCount }]] = await conn.query("SELECT COUNT(*) AS n FROM blocks");
if (blockCount > 0) {
  console.log("Demo data skipped: blocks already exist.");
  await conn.end();
  process.exit(0);
}

let demoPassword = process.env.SEED_DEMO_PASSWORD;
if (!demoPassword) {
  demoPassword = crypto.randomBytes(9).toString("base64url");
  const env = await readFile(envPath, "utf8");
  await appendFile(envPath, `${env.endsWith("\n") ? "" : "\n"}# Password for all demo accounts created by db:seed --demo\nSEED_DEMO_PASSWORD=${demoPassword}\n`);
}
const demoHash = await hash(demoPassword);

// ---- staff ----
const staff = [
  ["Ravi Menon", "warden.a@hostel.local", "9000000001", "warden"],
  ["Lakshmi Nair", "warden.b@hostel.local", "9000000002", "warden"],
  ["Joseph Thomas", "canteen@hostel.local", "9000000003", "canteen"],
  ["Suresh Kumar", "staff@hostel.local", "9000000004", "staff"],
  ["Meera Pillai", "assets@hostel.local", "9000000005", "asset"],
];
const staffIds = {};
for (const [name, email, mobile, role] of staff) {
  const [r] = await conn.query(
    "INSERT INTO users (name, email, mobile, password_hash, role) VALUES (?, ?, ?, ?, ?)",
    [name, email, mobile, demoHash, role]
  );
  staffIds[email] = r.insertId;
}

// ---- blocks, floors, rooms, beds ----
const blocks = [
  { name: "Aryabhata Block", code: "A", gender: "boys", floors: 3, warden: "warden.a@hostel.local" },
  { name: "Kalpana Block", code: "B", gender: "girls", floors: 2, warden: "warden.b@hostel.local" },
];
const roomsByGender = { boys: [], girls: [] };
for (const b of blocks) {
  const [br] = await conn.query(
    "INSERT INTO blocks (name, code, gender, warden_user_id, description) VALUES (?, ?, ?, ?, ?)",
    [b.name, b.code, b.gender, staffIds[b.warden], `${b.floors}-floor residential block`]
  );
  for (let level = 0; level < b.floors; level++) {
    const floorName = level === 0 ? "Ground Floor" : `Floor ${level}`;
    const [fr] = await conn.query("INSERT INTO floors (block_id, level, name) VALUES (?, ?, ?)", [br.insertId, level, floorName]);
    for (let n = 1; n <= 8; n++) {
      const number = `${b.code}${level}${String(n).padStart(2, "0")}`;
      const type = n <= 2 ? "ac" : "non_ac";
      const capacity = n === 8 ? 2 : 3;
      const status = level === 0 && n === 7 ? "maintenance" : "active";
      const [rr] = await conn.query(
        "INSERT INTO rooms (block_id, floor_id, room_number, room_type, capacity, status) VALUES (?, ?, ?, ?, ?, ?)",
        [br.insertId, fr.insertId, number, type, capacity, status]
      );
      const beds = [];
      for (let bed = 1; bed <= capacity; bed++) {
        const [bd] = await conn.query("INSERT INTO beds (room_id, bed_no) VALUES (?, ?)", [rr.insertId, bed]);
        beds.push(bd.insertId);
      }
      if (status === "active") roomsByGender[b.gender].push({ roomId: rr.insertId, beds });
    }
  }
}

// ---- students & parents ----
const boys = ["Arjun Krishnan", "Rahul Varma", "Aditya Kumar", "Vishnu Prasad", "Mohammed Ashiq", "Sreehari R", "Nikhil Joseph", "Karthik Subramanian", "Abhinav Das", "Gokul Raj", "Akhil Mathew", "Rohan Pillai", "Sanjay Iyer", "Fahad Rahman", "Deepak Menon", "Harikrishnan S", "Jithin George", "Amal Dev", "Varun Shetty", "Siddharth Rao", "Ajay Chandran", "Midhun Babu"];
const girls = ["Ananya Nair", "Meera Krishna", "Fathima Sherin", "Aishwarya Menon", "Gayathri Devi", "Sneha Thomas", "Diya Varghese", "Anjali Suresh", "Riya Joseph", "Nandana S", "Keerthana Raj", "Aparna Mohan", "Sana Fathima", "Devika Pillai"];
const courses = [["B.Tech", "Computer Science"], ["B.Tech", "Mechanical"], ["B.Tech", "Electronics"], ["BBA", "Management"], ["B.Sc", "Physics"], ["MCA", "Computer Applications"]];
const bloods = ["A+", "B+", "O+", "AB+", "O-", "B-"];
const fathers = ["Krishnan", "Varma", "Kumar", "Prasad", "Rahman", "Raghavan", "Joseph", "Subramanian", "Das", "Rajan", "Mathew", "Pillai", "Iyer", "Abdul", "Menon"];

let seq = 1;
async function addStudent(name, gender, allocateTo) {
  const reg = `HM${new Date().getFullYear()}${String(seq).padStart(3, "0")}`;
  const slug = name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/\.$/, "");
  const email = `${slug}@student.example.edu`;
  const mobile = `98${String(46000000 + seq * 137).padStart(8, "0")}`;
  const [course, dept] = courses[seq % courses.length];
  const [u] = await conn.query(
    "INSERT INTO users (name, email, mobile, password_hash, role, must_change_password) VALUES (?, ?, ?, ?, 'student', 1)",
    [name, email, mobile, demoHash]
  );
  const joined = new Date(Date.now() - (30 + seq * 3) * 86400000).toISOString().slice(0, 10);
  const [s] = await conn.query(
    `INSERT INTO students (user_id, reg_no, full_name, gender, course, department, year_of_study, mobile, email,
      blood_group, food_preference, joined_on, qr_salt, address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [u.insertId, reg, name, gender, course, dept, (seq % 4) + 1, mobile, email, bloods[seq % bloods.length],
      seq % 3 === 0 ? "veg" : "non_veg", joined, salt(), "Kerala, India"]
  );
  const father = `${fathers[seq % fathers.length]} ${name.split(" ")[0] === "Mohammed" ? "Ali" : "K"}`;
  const pMobile = `94${String(47000000 + seq * 211).padStart(8, "0")}`;
  const [pu] = await conn.query(
    "INSERT INTO users (name, email, mobile, password_hash, role) VALUES (?, ?, ?, ?, 'parent')",
    [father, `parent.${slug}@example.com`, pMobile, demoHash]
  );
  const [p] = await conn.query(
    "INSERT INTO parents (user_id, name, relation, mobile, whatsapp, email) VALUES (?, ?, 'father', ?, ?, ?)",
    [pu.insertId, father, pMobile, pMobile, `parent.${slug}@example.com`]
  );
  await conn.query("INSERT INTO student_parents (student_id, parent_id) VALUES (?, ?)", [s.insertId, p.insertId]);
  if (allocateTo) {
    await conn.query(
      "INSERT INTO room_allocations (student_id, room_id, bed_id, start_date) VALUES (?, ?, ?, ?)",
      [s.insertId, allocateTo.roomId, allocateTo.bedId, joined]
    );
  }
  seq++;
}

function bedPlan(rooms, count) {
  // Fill whole rooms first for the first half, then spread the rest one per room,
  // so the board shows a realistic mix of full, partly filled and empty rooms.
  const plan = [];
  const half = Math.floor(rooms.length / 3);
  for (const r of rooms.slice(0, half)) for (const bedId of r.beds) { plan.push({ roomId: r.roomId, bedId }); }
  for (const r of rooms.slice(half)) if (r.beds.length && plan.length < count) { plan.push({ roomId: r.roomId, bedId: r.beds[0] }); }
  return plan.slice(0, count);
}

const boyBeds = bedPlan(roomsByGender.boys, boys.length - 3);
for (let i = 0; i < boys.length; i++) await addStudent(boys[i], "male", boyBeds[i]);
const girlBeds = bedPlan(roomsByGender.girls, girls.length - 2);
for (let i = 0; i < girls.length; i++) await addStudent(girls[i], "female", girlBeds[i]);

console.log(`Demo data created: ${blocks.length} blocks, ${seq - 1} students. Demo account password is SEED_DEMO_PASSWORD in .env.local.`);
await conn.end();
