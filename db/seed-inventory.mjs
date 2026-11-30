// Demo inventory & waste data: items, suppliers, weekly menu, 3 weeks of purchases (some with a sample PDF bill),
// daily issues to the kitchen, and 2 weeks of production / waste entries. Skips if items already exist.
import { mkdir, writeFile } from "node:fs/promises";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import mysql from "mysql2/promise";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
config({ path: path.join(ROOT, ".env.local") });
const UPLOADS = path.resolve(ROOT, process.env.UPLOAD_DIR || "./storage/uploads");

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST || "localhost",
  port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.DATABASE_USER || "root",
  password: process.env.DATABASE_PASSWORD || "",
  database: process.env.DATABASE_NAME || "hostel_management",
  dateStrings: true,
});

const [[{ n }]] = await conn.query("SELECT COUNT(*) AS n FROM inventory_items");
if (n > 0) {
  console.log("Inventory demo skipped: items already exist.");
  process.exit(0);
}

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pad = (x) => String(x).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return ymd(d);
};
const round = (x, p = 1) => Math.round(x * 10 ** p) / 10 ** p;

const [[canteen]] = await conn.query("SELECT id FROM users WHERE role = 'canteen' ORDER BY id LIMIT 1");
const [[admin]] = await conn.query("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
const by = canteen?.id ?? admin.id;
const [cats] = await conn.query("SELECT id, name FROM item_categories");
const cat = (name) => cats.find((c) => c.name === name).id;

// name, category, unit, min, perishable, rate, daily use, buy every N days, buy qty
const ITEMS = [
  ["Rice (matta)", "Rice & Grains", "kg", 50, 0, 52, 14, 7, 110],
  ["Wheat flour (atta)", "Rice & Grains", "kg", 20, 0, 42, 4, 7, 30],
  ["Rava", "Rice & Grains", "kg", 10, 0, 48, 2, 10, 20],
  ["Toor dal", "Pulses", "kg", 10, 0, 138, 2.2, 7, 16],
  ["Green gram", "Pulses", "kg", 5, 0, 112, 0.8, 10, 8],
  ["Sugar", "Groceries", "kg", 10, 0, 44, 2, 10, 20],
  ["Tea powder", "Groceries", "kg", 2, 0, 420, 0.35, 14, 5],
  ["Salt", "Groceries", "kg", 5, 0, 22, 0.6, 14, 10],
  ["Coconut oil", "Oil", "litre", 10, 0, 210, 1.6, 7, 12],
  ["Sunflower oil", "Oil", "litre", 10, 0, 135, 1.2, 10, 12],
  ["Chilli powder", "Spices & Masala", "kg", 2, 0, 320, 0.25, 14, 4],
  ["Turmeric powder", "Spices & Masala", "kg", 1, 0, 260, 0.08, 21, 2],
  ["Onion", "Vegetables", "kg", 20, 1, 38, 6, 3, 20],
  ["Tomato", "Vegetables", "kg", 10, 1, 30, 4, 3, 14],
  ["Potato", "Vegetables", "kg", 15, 1, 34, 4.5, 4, 20],
  ["Mixed vegetables", "Vegetables", "kg", 15, 1, 45, 8, 2, 18],
  ["Banana (nendran)", "Others", "dozen", 10, 1, 60, 4, 3, 12],
  ["Sardine (mathi)", "Fish", "kg", 0, 1, 160, 0, 0, 0],
  ["Chicken", "Meat & Chicken", "kg", 0, 1, 210, 0, 0, 0],
  ["Eggs", "Eggs", "nos", 60, 1, 6.5, 30, 3, 120],
  ["Milk", "Dairy", "litre", 20, 1, 52, 18, 1, 20],
  ["LPG cylinder (commercial)", "Gas & Fuel", "cylinder", 2, 0, 1850, 0.35, 7, 3],
];
const SUPPLIERS = [
  ["Ernakulam Rice Traders", "Shibu P.", "9447100201", "32ABCDE1234F1Z5", "Market Road, Kochi"],
  ["Fresh Veg Mart", "Anwar K.", "9447100202", null, "Vegetable Market, Kochi"],
  ["Sea Catch Fish Stall", "Raju", "9447100203", null, "Fish Market, Vypin"],
  ["Milma Dairy Point", "Suma", "9447100204", "32MILMA5678G1Z2", "Kaloor, Kochi"],
  ["Indane Gas Agency", "Office", "9447100205", "32INDNE9012H1Z8", "Edappally, Kochi"],
];
const supplierFor = (category) =>
  ({ Vegetables: 2, Others: 2, Fish: 3, "Meat & Chicken": 3, Dairy: 4, Eggs: 2, "Gas & Fuel": 5 })[category] ?? 1;

const itemIds = {};
for (const [name, c, unit, min, per] of ITEMS) {
  const [r] = await conn.query("INSERT INTO inventory_items (name, category_id, unit, min_stock, perishable) VALUES (?, ?, ?, ?, ?)", [name, cat(c), unit, min, per]);
  itemIds[name] = r.insertId;
}
const supIds = [];
for (const s of SUPPLIERS) {
  const [r] = await conn.query("INSERT INTO suppliers (name, contact_person, phone, gstin, address) VALUES (?, ?, ?, ?, ?)", s);
  supIds.push(r.insertId);
}

// Weekly menu (1 = Monday)
const MENU = {
  1: ["Puttu, Kadala curry, Tea", "Rice, Sambar, Thoran, Pickle", "Banana fry, Tea", "Chapathi, Veg kurma, Rice"],
  2: ["Idli, Sambar, Chutney, Tea", "Rice, Fish curry, Cabbage thoran", "Pazham pori, Tea", "Rice, Dal fry, Egg roast"],
  3: ["Dosa, Chutney, Sambar, Tea", "Rice, Sambar, Avial, Pappadam", "Biscuits, Tea", "Chapathi, Chicken curry, Rice"],
  4: ["Upma, Banana, Tea", "Rice, Moru curry, Beans thoran", "Cutlet, Tea", "Rice, Rasam, Potato fry"],
  5: ["Appam, Veg stew, Tea", "Rice, Fish fry, Sambar", "Sukhiyan, Tea", "Chapathi, Green gram curry, Rice"],
  6: ["Puttu, Green gram curry, Tea", "Veg biriyani, Raita, Pickle", "Banana, Tea", "Rice, Sambar, Omelette"],
  7: ["Idiyappam, Egg curry, Tea", "Rice, Chicken curry, Thoran, Payasam", "Vada, Tea", "Chapathi, Veg kurma, Rice"],
};
const meals = ["breakfast", "lunch", "snacks", "dinner"];
for (const [wd, list] of Object.entries(MENU)) {
  for (let i = 0; i < 4; i++) await conn.query("INSERT INTO weekly_menu (weekday, meal_code, dishes) VALUES (?, ?, ?)", [wd, meals[i], list[i]]);
}

// Sample PDF bill
function pdfBill(title, lines, total) {
  const text = [title, "", ...lines, "", `TOTAL: Rs ${total.toFixed(2)}`, "", "Demo bill - Hostel Management"].map((t, i) => `BT /F1 ${i === 0 ? 16 : 11} Tf 50 ${780 - i * 20} Td (${t.replace(/[()\\]/g, "")}) Tj ET`).join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
  ];
  let out = "%PDF-1.4\n";
  const offs = [];
  objs.forEach((o, i) => {
    offs.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, "latin1");
}

const stock = Object.fromEntries(ITEMS.map(([name]) => [name, 0]));
async function txn(item, date, type, q, extra = {}) {
  stock[item] = round(stock[item] + q, 3);
  await conn.query("INSERT INTO stock_transactions (item_id, txn_date, type, qty_change, meal_code, purchase_id, reason, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
    itemIds[item], date, type, q, extra.meal ?? null, extra.purchase ?? null, extra.reason ?? null, by,
  ]);
}

// Opening stock 21 days ago
for (const [name, , , min, , , use] of ITEMS) if (use > 0) await txn(name, day(-21), "opening", round(Math.max(min, use * 5)), { reason: "Opening stock" });

let purchaseCount = 0;
for (let off = -20; off <= 0; off++) {
  const date = day(off);
  const weekday = new Date(`${date}T00:00:00`).getDay() || 7;
  // Group today's buys by supplier
  const bySupplier = new Map();
  for (const [name, c, , , , rate, , every, buyQty] of ITEMS) {
    let q = 0;
    if (every && (off + 21) % every === 0) q = buyQty;
    if (name === "Sardine (mathi)" && [2, 5].includes(weekday)) q = 9;
    if (name === "Chicken" && [3, 7].includes(weekday)) q = 12;
    if (!q) continue;
    const sup = supplierFor(c);
    bySupplier.set(sup, [...(bySupplier.get(sup) ?? []), { name, q, rate: round(rate * (0.95 + rand() * 0.1), 2) }]);
  }
  for (const [sup, lines] of bySupplier) {
    const total = lines.reduce((a, l) => a + round(l.q * l.rate, 2), 0);
    const noBill = sup === 2 && rand() < 0.25;
    const status = off < -3 ? "verified" : "pending";
    const [p] = await conn.query(
      `INSERT INTO purchases (purchase_date, supplier_id, bill_no, payment_mode, total_amount, no_bill_reason, status, verified_by, verified_at, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [date, noBill ? null : supIds[sup - 1], noBill ? null : `B${1000 + purchaseCount}`, sup === 5 ? "bank" : rand() < 0.5 ? "cash" : "upi", round(total, 2),
        noBill ? "Bought from roadside vendor, no bill given" : null, status, status === "verified" ? admin.id : null, status === "verified" ? `${date} 18:00:00` : null, by, `${date} 08:30:00`]
    );
    for (const l of lines) {
      await conn.query("INSERT INTO purchase_items (purchase_id, item_id, quantity, rate, amount) VALUES (?, ?, ?, ?, ?)", [p.insertId, itemIds[l.name], l.q, l.rate, round(l.q * l.rate, 2)]);
      await txn(l.name, date, "purchase", l.q, { purchase: p.insertId });
    }
    if (!noBill) {
      const rel = path.posix.join("bills", date.slice(0, 4), date.slice(5, 7), `${crypto.randomUUID()}.pdf`);
      await mkdir(path.dirname(path.join(UPLOADS, rel)), { recursive: true });
      const buf = pdfBill(SUPPLIERS[sup - 1][0], lines.map((l) => `${l.name}  ${l.q} x Rs ${l.rate} = Rs ${round(l.q * l.rate, 2)}`), total);
      await writeFile(path.join(UPLOADS, rel), buf);
      await conn.query("INSERT INTO purchase_bills (purchase_id, file_path, original_name, mime, size_bytes, uploaded_by) VALUES (?, ?, ?, 'application/pdf', ?, ?)", [p.insertId, rel, `bill-${p.insertId}.pdf`, buf.length, by]);
    }
    purchaseCount++;
  }

  // Daily issues to the kitchen (never more than in stock)
  for (const [name, , , , , , use] of ITEMS) {
    let q = use;
    if (name === "Sardine (mathi)" && [2, 5].includes(weekday)) q = 8.5;
    if (name === "Chicken" && [3, 7].includes(weekday)) q = 11;
    q = round(Math.min(stock[name], q * (0.85 + rand() * 0.3)), 2);
    if (off === 0) q = round(q * 0.5, 2); // only half the day so far
    if (q > 0) await txn(name, date, "issue", -q, { meal: name === "Milk" || name === "Tea powder" ? "breakfast" : name.includes("Rice") ? "lunch" : null });
  }
  if (off === -6) await txn("Tomato", date, "spoiled", -2, { reason: "Rotten after rain" });
}

// Production & waste for the last 14 days (today only for meals already over)
const KG = { rice: 34, curry: 12, side: 7, snack: 6, bread: 10, tea: 9, sweet: 6 };
const kindOf = (d) =>
  /rice|biriyani/i.test(d) ? "rice" : /tea/i.test(d) ? "tea" : /payasam/i.test(d) ? "sweet" : /puttu|idli|dosa|appam|chapathi|idiyappam|upma/i.test(d) ? "bread" : /fry|thoran|pickle|pappadam|raita|omelette|banana|chutney/i.test(d) ? "side" : /pori|biscuit|cutlet|sukhiyan|vada/i.test(d) ? "snack" : "curry";
const [mealTimes] = await conn.query("SELECT code, TIME_FORMAT(end_time,'%H:%i') AS e FROM meal_types");
const now = `${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`;
const reasons = ["over_production", "over_production", "students_absent", "students_absent", "quality_issue", "spoiled"];
for (let off = -13; off <= 0; off++) {
  const date = day(off);
  const weekday = new Date(`${date}T00:00:00`).getDay() || 7;
  for (let i = 0; i < 4; i++) {
    const code = meals[i];
    if (off === 0 && now < mealTimes.find((m) => m.code === code).e) continue;
    for (const dish of MENU[weekday][i].split(",").map((d) => d.trim())) {
      const prepared = round(KG[kindOf(dish)] * (0.9 + rand() * 0.25));
      const usedShare = 0.78 + rand() * 0.2 + (off > -7 ? 0.03 : 0); // slightly better this week
      const used = round(Math.min(prepared, prepared * usedShare));
      await conn.query("INSERT INTO food_production (prod_date, meal_code, dish, prepared_kg, used_kg, waste_reason, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)", [
        date, code, dish, prepared, used, prepared - used > 0 ? reasons[Math.floor(rand() * reasons.length)] : null, by,
      ]);
    }
    if (rand() < 0.7) await conn.query("INSERT INTO plate_waste (waste_date, meal_code, kg, created_by) VALUES (?, ?, ?, ?)", [date, code, round(0.8 + rand() * 2.5), by]);
  }
}

console.log(`Inventory demo created: ${ITEMS.length} items, ${SUPPLIERS.length} suppliers, ${purchaseCount} purchases, 14 days of waste entries.`);
await conn.end();
