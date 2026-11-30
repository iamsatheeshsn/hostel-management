// Demo data for the Asset Desk and complaints: asset types, numbered assets in every room and
// in the kitchen / dining hall, technicians, and a few complaints at different stages.
// Run after `npm run db:seed -- --demo`. Safe to run again: parts that already have data are skipped.
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import mysql from "mysql2/promise";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
config({ path: path.join(root, ".env.local") });
const UPLOADS = path.resolve(root, process.env.UPLOAD_DIR || "./storage/uploads");

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST || "localhost",
  port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.DATABASE_USER || "root",
  password: process.env.DATABASE_PASSWORD || "",
  database: process.env.DATABASE_NAME || "hostel_management",
});
const [[admin]] = await conn.query("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
const byUser = admin?.id ?? null;

// ---------- Asset types ----------
const TYPES = [
  ["Study chair", "furniture", "CHR"],
  ["Study table", "furniture", "DSK"],
  ["Cot", "furniture", "COT"],
  ["Wardrobe", "furniture", "WRD"],
  ["Ceiling fan", "electrical", "FAN"],
  ["Tube light", "electrical", "LGT"],
  ["Mattress", "bedding", "MAT"],
  ["Steel plate", "kitchenware", "PLT"],
  ["Steel tumbler", "kitchenware", "TMB"],
  ["Spoon", "kitchenware", "SPN"],
  ["Cooking vessel", "kitchenware", "VSL"],
  ["Gas stove", "appliances", "STV"],
  ["Refrigerator", "appliances", "FRG"],
  ["Water purifier", "appliances", "PUR"],
  ["Dining table", "furniture", "DTB"],
  ["Dining bench", "furniture", "BNC"],
];

const [[{ n: typeCount }]] = await conn.query("SELECT COUNT(*) AS n FROM asset_types");
if (Number(typeCount) === 0) {
  await conn.query("INSERT INTO asset_types (name, category, prefix) VALUES ?", [TYPES]);
  console.log(`Asset types: ${TYPES.length} added`);
} else console.log("Asset types already there; skipped.");

const [typeRows] = await conn.query("SELECT id, prefix, next_no FROM asset_types");
const type = Object.fromEntries(typeRows.map((t) => [t.prefix, t]));
const [placeRows] = await conn.query("SELECT id, code FROM places");
const place = Object.fromEntries(placeRows.map((p) => [p.code, p.id]));

// ---------- Assets ----------
const [[{ n: assetCount }]] = await conn.query("SELECT COUNT(*) AS n FROM assets");
if (Number(assetCount) === 0) {
  const rows = []; // [prefix, room_id, place_id, status, purchase_date, cost, supplier, warranty]
  const add = (prefix, qty, loc, extra = {}) => {
    for (let i = 0; i < qty; i++) rows.push({ prefix, room: loc.room ?? null, place: loc.place ?? null, status: extra.status ?? "in_use", date: extra.date ?? "2025-06-02", cost: extra.cost ?? null, supplier: extra.supplier ?? null, warranty: extra.warranty ?? null });
  };
  const [rooms] = await conn.query("SELECT r.id, (SELECT COUNT(*) FROM beds b WHERE b.room_id = r.id) AS beds FROM rooms r ORDER BY r.id");
  for (const r of rooms) {
    const beds = Math.max(1, Number(r.beds));
    add("COT", beds, { room: r.id }, { cost: 6500, supplier: "Kerala Steel Furniture" });
    add("MAT", beds, { room: r.id }, { cost: 2400, supplier: "Sleepwell Dealers, Kochi" });
    add("CHR", beds, { room: r.id }, { cost: 1800, supplier: "Kerala Steel Furniture" });
    add("DSK", beds, { room: r.id }, { cost: 3200, supplier: "Kerala Steel Furniture" });
    add("WRD", 1, { room: r.id }, { cost: 9500, supplier: "Kerala Steel Furniture" });
    add("FAN", 1, { room: r.id }, { cost: 2100, supplier: "Bright Electricals", warranty: "2027-06-01" });
    add("LGT", 2, { room: r.id }, { cost: 450, supplier: "Bright Electricals" });
  }
  add("PLT", 120, { place: place.KIT }, { cost: 180, supplier: "Metro Steel Utensils" });
  add("TMB", 120, { place: place.KIT }, { cost: 90, supplier: "Metro Steel Utensils" });
  add("SPN", 150, { place: place.KIT }, { cost: 35, supplier: "Metro Steel Utensils" });
  add("VSL", 18, { place: place.KIT }, { cost: 2600, supplier: "Metro Steel Utensils" });
  add("STV", 2, { place: place.KIT }, { cost: 14500, supplier: "Gas Agency, Thrissur", warranty: "2026-12-31" });
  add("FRG", 1, { place: place.KIT }, { cost: 38000, supplier: "Bright Electricals", warranty: "2028-03-31" });
  add("PUR", 2, { place: place.DIN }, { cost: 16500, supplier: "AquaPure Services", warranty: "2027-01-31" });
  add("DTB", 10, { place: place.DIN }, { cost: 7800, supplier: "Kerala Steel Furniture" });
  add("BNC", 20, { place: place.DIN }, { cost: 3400, supplier: "Kerala Steel Furniture" });
  // Spares in the store, and a few that need attention
  add("CHR", 8, {}, { status: "in_store", cost: 1800, supplier: "Kerala Steel Furniture", date: "2026-05-20" });
  add("FAN", 4, {}, { status: "in_store", cost: 2100, supplier: "Bright Electricals", date: "2026-05-20", warranty: "2028-05-20" });
  add("MAT", 6, { place: place.STR }, { status: "in_store", cost: 2400, supplier: "Sleepwell Dealers, Kochi", date: "2026-05-20" });

  const counters = Object.fromEntries(typeRows.map((t) => [t.prefix, t.next_no]));
  const values = rows.map((r) => {
    const no = `${r.prefix}-${String(counters[r.prefix]++).padStart(5, "0")}`;
    return [no, type[r.prefix].id, r.room, r.place, r.status, r.date, r.cost, r.supplier, r.warranty, byUser];
  });
  for (let i = 0; i < values.length; i += 500) {
    await conn.query("INSERT INTO assets (asset_no, asset_type_id, room_id, place_id, status, purchase_date, cost, supplier, warranty_until, created_by) VALUES ?", [values.slice(i, i + 500)]);
  }
  for (const [prefix, next] of Object.entries(counters)) await conn.query("UPDATE asset_types SET next_no = ? WHERE prefix = ?", [next, prefix]);
  await conn.query(
    `INSERT INTO asset_moves (asset_id, action, to_room_id, to_place_id, to_status, note, moved_by, moved_at)
     SELECT id, 'added', room_id, place_id, status, 'Opening stock', created_by, CONCAT(purchase_date, ' 10:00:00') FROM assets`
  );
  // A damaged chair and a fan under repair, with history
  const [[chair]] = await conn.query("SELECT id, room_id FROM assets WHERE asset_no = 'CHR-00004'");
  if (chair) {
    await conn.query("UPDATE assets SET status = 'damaged' WHERE id = ?", [chair.id]);
    await conn.query("INSERT INTO asset_moves (asset_id, action, from_room_id, to_room_id, from_status, to_status, note, moved_by) VALUES (?, 'status', ?, ?, 'in_use', 'damaged', 'Leg broken', ?)", [chair.id, chair.room_id, chair.room_id, byUser]);
  }
  console.log(`Assets: ${values.length} added in ${rooms.length} rooms, the kitchen, dining hall and store`);
} else console.log("Assets already there; skipped.");

// ---------- Technicians ----------
const TECHS = [
  ["Rajan K.", "electrical", "rajan.electrician@example.com", "9847000101"],
  ["Biju Mathew", "plumbing", "biju.plumber@example.com", "9847000102"],
  ["Thomas Joseph", "furniture", "thomas.carpenter@example.com", "9847000103"],
  ["CleanCare Services", "cleaning", "cleancare@example.com", "9847000104"],
  ["Anil (NetLink)", "internet", "netlink.support@example.com", "9847000105"],
];
const [[{ n: techCount }]] = await conn.query("SELECT COUNT(*) AS n FROM technicians");
if (Number(techCount) === 0) {
  await conn.query("INSERT INTO technicians (name, trade, email, phone) VALUES ?", [TECHS]);
  console.log(`Technicians: ${TECHS.length} added (example.com emails)`);
} else console.log("Technicians already there; skipped.");
const [techRows] = await conn.query("SELECT id, trade FROM technicians");
const tech = Object.fromEntries(techRows.map((t) => [t.trade, t.id]));

// ---------- Placeholder photos (simple generated PNGs) ----------
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (t, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(t), data]);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};
/** A 480×360 picture: a soft gradient with a darker shape in the middle. */
function png([r1, g1, b1], [r2, g2, b2], shape) {
  const w = 480, h = 360;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const t = (x + y) / (w + h);
      let r = r1 + (r2 - r1) * t, g = g1 + (g2 - g1) * t, b = b1 + (b2 - b1) * t;
      const dx = x - w / 2, dy = y - h / 2;
      const inside = shape === "circle" ? dx * dx + dy * dy < 90 * 90 : Math.abs(dx) < 120 && Math.abs(dy) < 70;
      if (inside) (r *= 0.55), (g *= 0.55), (b *= 0.55);
      const o = y * (w * 3 + 1) + 1 + x * 3;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
async function savePhoto(colors, shape) {
  const now = new Date();
  const rel = path.posix.join("complaints", String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"), `${crypto.randomUUID()}.png`);
  const abs = path.join(UPLOADS, rel);
  await mkdir(path.dirname(abs), { recursive: true });
  const data = png(...colors, shape);
  await writeFile(abs, data);
  return { rel, size: data.length };
}

// ---------- Complaints ----------
const [[{ n: complaintCount }]] = await conn.query("SELECT COUNT(*) AS n FROM complaints");
if (Number(complaintCount) === 0) {
  const [residents] = await conn.query(
    `SELECT s.id, s.user_id, ra.room_id, r.room_number FROM students s JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL JOIN rooms r ON r.id = ra.room_id
      WHERE s.status = 'active' ORDER BY r.id, s.id`
  );
  const [[warden]] = await conn.query("SELECT id FROM users WHERE role = 'warden' AND status = 'active' ORDER BY id LIMIT 1");
  const office = warden?.id ?? byUser;
  const pick = (i) => residents[Math.min(i, residents.length - 1)];
  const asset = async (roomId, prefix) => (await conn.query("SELECT a.id FROM assets a JOIN asset_types t ON t.id = a.asset_type_id WHERE a.room_id = ? AND t.prefix = ? ORDER BY a.id LIMIT 1", [roomId, prefix]))[0][0]?.id ?? null;
  const ago = (h) => new Date(Date.now() - h * 3600_000);
  const year = new Date().getFullYear();
  let seq = 0;

  const SAMPLES = [
    { s: pick(6), cat: "electrical", title: "Ceiling fan is not working", desc: "Fan stopped working last night. The regulator light is on but the fan doesn't spin.", asset: "FAN", photo: [[[255, 214, 102], [255, 159, 67]], "circle"], status: "submitted", steps: [["submitted", 3]] },
    { s: pick(0), cat: "plumbing", title: "Tap leaking in the washroom", desc: "Water keeps dripping from the tap near the door. The floor stays wet.", common: "1st floor washroom, A block", urgent: true, photo: [[[125, 211, 252], [37, 99, 235]], "rect"], status: "in_review", steps: [["submitted", 26], ["in_review", 24, "Plumber will be called tomorrow morning."]] },
    { s: pick(2), cat: "furniture", title: "Chair leg is broken", desc: "One leg of my study chair came loose. Can't sit on it.", asset: "CHR", photo: [[[253, 186, 116], [194, 65, 12]], "rect"], status: "assigned", tech: "furniture", steps: [["submitted", 52], ["in_review", 50], ["assigned", 48, "Please bring a replacement leg.", "not_set_up"]] },
    { s: pick(9), cat: "internet", title: "Wi-Fi very slow in the room", desc: "Wi-Fi drops every few minutes since Monday. Others in the corridor have the same issue.", status: "in_progress", tech: "internet", steps: [["submitted", 80], ["assigned", 76, null, "sent"], ["in_progress", 30, "Router being replaced on the 2nd floor."]] },
    { s: pick(12), cat: "electrical", title: "Tube light flickering", desc: "The tube light near the window keeps flickering.", asset: "LGT", photo: [[[226, 232, 240], [100, 116, 139]], "rect"], done: [[[167, 243, 208], [5, 150, 105]], "rect"], status: "resolved", tech: "electrical", steps: [["submitted", 60], ["in_review", 58], ["assigned", 56, null, "sent"], ["in_progress", 30], ["resolved", 20, "Replaced the starter and the tube."]] },
    { s: pick(15), cat: "cleaning", title: "Room not cleaned this week", desc: "The housekeeping staff did not come to our room this week.", status: "closed", tech: "cleaning", steps: [["submitted", 170], ["in_review", 168], ["assigned", 166, null, "sent"], ["resolved", 150, "Room cleaned and the schedule fixed."], ["closed", 140, "Confirmed fixed by the student"]] },
  ];

  for (const x of SAMPLES) {
    if (!x.s) continue;
    const ticket = `CMP-${year}-${String(++seq).padStart(4, "0")}`;
    const created = ago(x.steps[0][1]);
    const last = ago(x.steps.at(-1)[1]);
    const resolved = x.steps.find((s) => s[0] === "resolved");
    const assigned = x.steps.find((s) => s[0] === "assigned");
    const [r] = await conn.query(
      `INSERT INTO complaints (ticket_no, student_id, room_id, location_note, category, title, description, priority, asset_id, status, technician_id, assigned_at, resolution_note, resolved_at, resolved_by, closed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ticket, x.s.id, x.common ? null : x.s.room_id, x.common ?? null, x.cat, x.title, x.desc, x.urgent ? "urgent" : "normal",
        x.asset && !x.common ? await asset(x.s.room_id, x.asset) : null,
        x.status, x.tech ? tech[x.tech] ?? null : null, assigned ? ago(assigned[1]) : null,
        resolved ? resolved[2] : null, resolved ? ago(resolved[1]) : null, resolved ? office : null,
        x.status === "closed" ? last : null, created, last,
      ]
    );
    for (const [status, h, note, email] of x.steps) {
      await conn.query("INSERT INTO complaint_events (complaint_id, status, note, technician_id, email_status, by_user_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)", [
        r.insertId, status, note ?? null, status === "assigned" ? tech[x.tech] ?? null : null, email ?? null,
        status === "submitted" || (status === "closed" && x.status === "closed") ? x.s.user_id : office, ago(h),
      ]);
    }
    for (const [kind, spec] of [["report", x.photo], ["completion", x.done]]) {
      if (!spec) continue;
      const f = await savePhoto(spec[0], spec[1]);
      await conn.query("INSERT INTO complaint_files (complaint_id, kind, file_path, mime, size_bytes, original_name, uploaded_by, created_at) VALUES (?, ?, ?, 'image/png', ?, ?, ?, ?)", [
        r.insertId, kind, f.rel, f.size, kind === "report" ? "photo.png" : "after.png", kind === "report" ? x.s.user_id : office, kind === "report" ? created : last,
      ]);
    }
  }
  console.log(`Complaints: ${seq} sample tickets at different stages`);
} else console.log("Complaints already there; skipped.");

await conn.end();
