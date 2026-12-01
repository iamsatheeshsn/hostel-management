import { query } from "./db";

export type ColType = "text" | "int" | "num" | "kg" | "money" | "date" | "datetime" | "pct";
export type Column = { key: string; label: string; type?: ColType; total?: boolean; width?: number };
export type Row = Record<string, string | number | null>;

export type ReportDef = {
  key: string;
  title: string;
  description: string;
  group: "Residents" | "Food" | "Canteen" | "Office" | "Complaints & assets";
  range: boolean;
  columns: Column[];
  /** Columns added at run time, e.g. custom master lists shown on the student form */
  extraColumns?: () => Promise<Column[]>;
  run: (from: string, to: string) => Promise<Row[]>;
};

const end = (to: string) => `${to} 23:59:59`;

export const REPORTS: ReportDef[] = [
  {
    key: "occupancy",
    title: "Room occupancy",
    description: "Every room with its beds, who lives there and how many beds are free.",
    group: "Residents",
    range: false,
    columns: [
      { key: "block", label: "Block", width: 18 },
      { key: "floor", label: "Floor", width: 14 },
      { key: "room", label: "Room", width: 10 },
      { key: "type", label: "Type", width: 9 },
      { key: "status", label: "Status", width: 13 },
      { key: "capacity", label: "Beds", type: "int", total: true },
      { key: "occupied", label: "Occupied", type: "int", total: true },
      { key: "vacant", label: "Vacant", type: "int", total: true },
      { key: "occupants", label: "Students", width: 50 },
    ],
    run: () =>
      query<Row>(
        `SELECT b.name AS block, f.name AS floor, r.room_number AS room, IF(r.room_type='ac','AC','Non-AC') AS type,
                CONCAT(UPPER(LEFT(r.status,1)), SUBSTRING(r.status,2)) AS status, r.capacity,
                COUNT(ra.id) AS occupied, IF(r.status='active', r.capacity - COUNT(ra.id), 0) AS vacant,
                GROUP_CONCAT(s.full_name ORDER BY s.full_name SEPARATOR ', ') AS occupants
           FROM rooms r JOIN blocks b ON b.id = r.block_id JOIN floors f ON f.id = r.floor_id
           LEFT JOIN room_allocations ra ON ra.room_id = r.id AND ra.end_date IS NULL
           LEFT JOIN students s ON s.id = ra.student_id
          GROUP BY r.id ORDER BY b.code, f.level, r.room_number`
      ),
  },
  {
    key: "students",
    title: "Student directory",
    description: "All residents with course, room, food preference and parent contact.",
    group: "Residents",
    range: false,
    columns: [
      { key: "reg_no", label: "Reg. no", width: 12 },
      { key: "full_name", label: "Name", width: 22 },
      { key: "gender", label: "Gender", width: 8 },
      { key: "course", label: "Course", width: 18 },
      { key: "year", label: "Year", type: "int" },
      { key: "mobile", label: "Mobile", width: 12 },
      { key: "email", label: "Email", width: 28 },
      { key: "room", label: "Room", width: 10 },
      { key: "food", label: "Food", width: 9 },
      { key: "status", label: "Status", width: 11 },
      { key: "joined_on", label: "Joined", type: "date" },
      { key: "parent", label: "Parent", width: 20 },
      { key: "parent_mobile", label: "Parent mobile", width: 13 },
      { key: "parent_email", label: "Parent email", width: 28 },
    ],
    extraColumns: async () =>
      (await query<{ code: string; title: string }>("SELECT code, title FROM master_categories WHERE is_system = 0 AND is_active = 1 AND show_on_student = 1 ORDER BY sort_order, title")).map(
        (c) => ({ key: `x_${c.code}`, label: c.title, width: 18 })
      ),
    run: async () => {
      const rows = await query<Row>(
        `SELECT s.id AS _id, s.reg_no, s.full_name, CONCAT(UPPER(LEFT(s.gender,1)), SUBSTRING(s.gender,2)) AS gender,
                TRIM(CONCAT(COALESCE(s.course,''), ' ', COALESCE(s.department,''))) AS course, s.year_of_study AS year, s.mobile, s.email,
                CONCAT(COALESCE(b.code,''), ' ', COALESCE(r.room_number,'')) AS room, IF(s.food_preference='veg','Veg','Non-veg') AS food,
                CASE s.status WHEN 'active' THEN 'In hostel' WHEN 'on_leave' THEN 'On leave' WHEN 'vacated' THEN 'Left' ELSE 'Suspended' END AS status,
                s.joined_on, p.name AS parent, p.mobile AS parent_mobile, p.email AS parent_email
           FROM students s
           LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL
           LEFT JOIN rooms r ON r.id = ra.room_id LEFT JOIN blocks b ON b.id = r.block_id
           LEFT JOIN student_parents sp ON sp.student_id = s.id AND sp.is_primary = 1 LEFT JOIN parents p ON p.id = sp.parent_id
          ORDER BY s.status = 'vacated', s.full_name`
      );
      // Values chosen from custom lists, as x_<list code> columns
      const extras = await query<{ student_id: number; category_code: string; label: string }>(
        `SELECT smv.student_id, smv.category_code, v.label FROM student_master_values smv JOIN master_values v ON v.id = smv.value_id`
      );
      const byStudent = new Map<number, Row>();
      extras.forEach((e) => byStudent.set(e.student_id, { ...(byStudent.get(e.student_id) ?? {}), [`x_${e.category_code}`]: e.label }));
      return rows.map((r) => ({ ...r, ...(byStudent.get(Number(r._id)) ?? {}) }));
    },
  },
  {
    key: "leave",
    title: "Leave & movement",
    description: "Leave requests in the period with decisions and actual leaving / return times.",
    group: "Residents",
    range: true,
    columns: [
      { key: "full_name", label: "Student", width: 22 },
      { key: "reg_no", label: "Reg. no", width: 12 },
      { key: "type", label: "Type", width: 12 },
      { key: "from_at", label: "From", type: "datetime" },
      { key: "to_at", label: "To", type: "datetime" },
      { key: "reason", label: "Reason", width: 30 },
      { key: "status", label: "Status", width: 11 },
      { key: "out_at", label: "Left at", type: "datetime" },
      { key: "in_at", label: "Returned at", type: "datetime" },
      { key: "decided_by", label: "Decided by", width: 16 },
    ],
    run: (from, to) =>
      query<Row>(
        `SELECT s.full_name, s.reg_no, COALESCE(lt.label, l.leave_type) AS type,
                l.from_at, l.to_at, l.reason, CONCAT(UPPER(LEFT(l.status,1)), SUBSTRING(l.status,2)) AS status,
                (SELECT MIN(moved_at) FROM movements m WHERE m.leave_id = l.id AND m.direction='out') AS out_at,
                (SELECT MAX(moved_at) FROM movements m WHERE m.leave_id = l.id AND m.direction='in') AS in_at,
                u.name AS decided_by
           FROM leave_requests l JOIN students s ON s.id = l.student_id LEFT JOIN users u ON u.id = l.decided_by
           LEFT JOIN master_values lt ON lt.type = 'leave_type' AND lt.code = l.leave_type
          WHERE l.from_at <= ? AND l.to_at >= ? ORDER BY l.from_at`,
        [end(to), from]
      ),
  },
  {
    key: "meal_daily",
    title: "Daily meal attendance",
    description: "For each day and meal: booked, students served, extras, repeat servings and missed.",
    group: "Food",
    range: true,
    columns: [
      { key: "date", label: "Date", type: "date" },
      { key: "meal", label: "Meal", width: 15 },
      { key: "booked", label: "Booked", type: "int", total: true },
      { key: "served", label: "Served", type: "int", total: true },
      { key: "extra", label: "Extra (not booked)", type: "int", total: true },
      { key: "repeats", label: "Repeat servings", type: "int", total: true },
      { key: "missed", label: "Booked but missed", type: "int", total: true },
      { key: "taken_pct", label: "Booked & taken", type: "pct" },
    ],
    run: (from, to) =>
      query<Row>(
        `SELECT d.meal_date AS date, mt.name AS meal, d.booked, COALESCE(sv.served,0) AS served, COALESCE(sv.extra,0) AS extra, COALESCE(sv.repeats,0) AS repeats,
                GREATEST(d.booked - COALESCE(sv.planned,0), 0) AS missed,
                IF(d.booked > 0, COALESCE(sv.planned,0) / d.booked, NULL) AS taken_pct
           FROM (SELECT meal_date, meal_code, SUM(available) AS booked FROM meal_availability WHERE meal_date BETWEEN ? AND ? GROUP BY meal_date, meal_code) d
           JOIN meal_types mt ON mt.code = d.meal_code
           LEFT JOIN (SELECT meal_date, meal_code, SUM(serving_no = 1) AS served, SUM(serving_no = 1 AND planned = 1) AS planned, SUM(serving_no = 1 AND planned = 0) AS extra, SUM(serving_no > 1) AS repeats FROM meal_servings
                       WHERE meal_date BETWEEN ? AND ? GROUP BY meal_date, meal_code) sv ON sv.meal_date = d.meal_date AND sv.meal_code = d.meal_code
          ORDER BY d.meal_date, mt.sort_order`,
        [from, to, from, to]
      ),
  },
  {
    key: "meal_student",
    title: "Meal attendance by student",
    description: "Meals booked, taken and missed per student. Useful for mess bills.",
    group: "Food",
    range: true,
    columns: [
      { key: "reg_no", label: "Reg. no", width: 12 },
      { key: "full_name", label: "Name", width: 22 },
      { key: "room", label: "Room", width: 9 },
      { key: "booked", label: "Booked", type: "int", total: true },
      { key: "taken", label: "Taken", type: "int", total: true },
      { key: "extra", label: "Extra", type: "int", total: true },
      { key: "repeats", label: "Repeat servings", type: "int", total: true },
      { key: "missed", label: "Missed", type: "int", total: true },
      { key: "breakfast", label: "Breakfast", type: "int", total: true },
      { key: "lunch", label: "Lunch", type: "int", total: true },
      { key: "snacks", label: "Snacks", type: "int", total: true },
      { key: "dinner", label: "Dinner", type: "int", total: true },
    ],
    run: (from, to) =>
      query<Row>(
        `SELECT s.reg_no, s.full_name, r.room_number AS room,
                (SELECT COUNT(*) FROM meal_availability ma WHERE ma.student_id = s.id AND ma.available = 1 AND ma.meal_date BETWEEN ? AND ?) AS booked,
                COALESCE(SUM(ms.serving_no = 1), 0) AS taken, COALESCE(SUM(ms.serving_no = 1 AND ms.planned = 0), 0) AS extra, COALESCE(SUM(ms.serving_no > 1), 0) AS repeats,
                (SELECT COUNT(*) FROM meal_availability ma LEFT JOIN meal_servings x ON x.student_id = ma.student_id AND x.meal_date = ma.meal_date AND x.meal_code = ma.meal_code
                  WHERE ma.student_id = s.id AND ma.available = 1 AND ma.meal_date BETWEEN ? AND LEAST(?, CURDATE() - INTERVAL 1 DAY) AND x.id IS NULL) AS missed,
                SUM(ms.meal_code='breakfast' AND ms.serving_no = 1) AS breakfast, SUM(ms.meal_code='lunch' AND ms.serving_no = 1) AS lunch, SUM(ms.meal_code='snacks' AND ms.serving_no = 1) AS snacks, SUM(ms.meal_code='dinner' AND ms.serving_no = 1) AS dinner
           FROM students s
           LEFT JOIN meal_servings ms ON ms.student_id = s.id AND ms.meal_date BETWEEN ? AND ?
           LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL LEFT JOIN rooms r ON r.id = ra.room_id
          WHERE s.status <> 'vacated' OR ms.id IS NOT NULL
          GROUP BY s.id ORDER BY s.full_name`,
        [from, to, from, to, from, to]
      ),
  },
  {
    key: "waste",
    title: "Food waste",
    description: "Prepared and wasted kilograms per dish, plus plate waste.",
    group: "Food",
    range: true,
    columns: [
      { key: "date", label: "Date", type: "date" },
      { key: "meal", label: "Meal", width: 15 },
      { key: "dish", label: "Dish", width: 22 },
      { key: "prepared", label: "Prepared", type: "kg", total: true },
      { key: "waste", label: "Wasted", type: "kg", total: true },
      { key: "reason", label: "Reason", width: 18 },
    ],
    run: (from, to) =>
      query<Row>(
        `SELECT * FROM (
           SELECT fp.prod_date AS date, mt.name AS meal, mt.sort_order, fp.dish, fp.prepared_kg AS prepared, fp.used_kg AS used, fp.waste_kg AS waste,
                  COALESCE(wr.label, fp.waste_reason, '') AS reason
             FROM food_production fp JOIN meal_types mt ON mt.code = fp.meal_code
             LEFT JOIN master_values wr ON wr.type = 'waste_reason' AND wr.code = fp.waste_reason
            WHERE fp.prod_date BETWEEN ? AND ?
           UNION ALL
           SELECT pw.waste_date, mt.name, mt.sort_order, 'Plate / bin waste', NULL, NULL, pw.kg, ''
             FROM plate_waste pw JOIN meal_types mt ON mt.code = pw.meal_code WHERE pw.waste_date BETWEEN ? AND ?
         ) x ORDER BY date, sort_order, dish = 'Plate / bin waste', dish`,
        [from, to, from, to]
      ),
  },
  {
    key: "stock",
    title: "Stock summary",
    description: "Opening stock, purchased, issued, adjusted and closing stock per item for the period.",
    group: "Canteen",
    range: true,
    columns: [
      { key: "item", label: "Item", width: 24 },
      { key: "category", label: "Category", width: 16 },
      { key: "unit", label: "Unit", width: 8 },
      { key: "opening", label: "Opening", type: "num" },
      { key: "purchased", label: "Purchased", type: "num" },
      { key: "issued", label: "Issued", type: "num" },
      { key: "adjusted", label: "Adjusted", type: "num" },
      { key: "closing", label: "Closing", type: "num" },
      { key: "min_stock", label: "Minimum", type: "num" },
      { key: "spend", label: "Spent", type: "money", total: true },
    ],
    run: (from, to) =>
      query<Row>(
        `SELECT i.name AS item, c.name AS category, i.unit,
                COALESCE(SUM(CASE WHEN t.txn_date < ? THEN t.qty_change END), 0) AS opening,
                COALESCE(SUM(CASE WHEN t.txn_date BETWEEN ? AND ? AND t.type IN ('purchase','opening') THEN t.qty_change END), 0) AS purchased,
                COALESCE(-SUM(CASE WHEN t.txn_date BETWEEN ? AND ? AND t.type = 'issue' THEN t.qty_change END), 0) AS issued,
                COALESCE(SUM(CASE WHEN t.txn_date BETWEEN ? AND ? AND t.type IN ('spoiled','damaged','expired','correction') THEN t.qty_change END), 0) AS adjusted,
                COALESCE(SUM(CASE WHEN t.txn_date <= ? THEN t.qty_change END), 0) AS closing,
                i.min_stock,
                (SELECT COALESCE(SUM(pi.amount), 0) FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id WHERE pi.item_id = i.id AND p.purchase_date BETWEEN ? AND ?) AS spend
           FROM inventory_items i JOIN item_categories c ON c.id = i.category_id LEFT JOIN stock_transactions t ON t.item_id = i.id
          GROUP BY i.id ORDER BY c.sort_order, i.name`,
        [from, from, to, from, to, from, to, to, from, to]
      ),
  },
  {
    key: "purchases",
    title: "Purchase register",
    description: "Every purchase with supplier, items, amount, bill and verification status.",
    group: "Canteen",
    range: true,
    columns: [
      { key: "purchase_date", label: "Date", type: "date" },
      { key: "id", label: "No.", type: "int" },
      { key: "supplier", label: "Supplier", width: 22 },
      { key: "bill_no", label: "Bill no", width: 10 },
      { key: "items", label: "Items", width: 46 },
      { key: "payment", label: "Paid by", width: 10 },
      { key: "total_amount", label: "Amount", type: "money", total: true },
      { key: "bill", label: "Bill", width: 8 },
      { key: "status", label: "Status", width: 10 },
    ],
    run: (from, to) =>
      query<Row>(
        `SELECT p.purchase_date, p.id, COALESCE(s.name, 'Local market') AS supplier, p.bill_no,
                (SELECT GROUP_CONCAT(CONCAT(i.name, ' ', TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM pi.quantity)), ' ', i.unit) ORDER BY pi.id SEPARATOR ', ')
                   FROM purchase_items pi JOIN inventory_items i ON i.id = pi.item_id WHERE pi.purchase_id = p.id) AS items,
                CASE p.payment_mode WHEN 'cash' THEN 'Cash' WHEN 'upi' THEN 'UPI' WHEN 'bank' THEN 'Bank' ELSE 'Credit' END AS payment,
                p.total_amount, IF(EXISTS (SELECT 1 FROM purchase_bills b WHERE b.purchase_id = p.id), 'Yes', 'No bill') AS bill,
                IF(p.status = 'verified', 'Verified', 'To check') AS status
           FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id
          WHERE p.purchase_date BETWEEN ? AND ? ORDER BY p.purchase_date, p.id`,
        [from, to]
      ),
  },
  {
    key: "messages",
    title: "Messages to parents",
    description: "Every email and WhatsApp message created for parents, with delivery status.",
    group: "Office",
    range: true,
    columns: [
      { key: "created_at", label: "When", type: "datetime" },
      { key: "student", label: "Student", width: 22 },
      { key: "subject", label: "Message", width: 44 },
      { key: "channel", label: "Channel", width: 10 },
      { key: "to_address", label: "To", width: 26 },
      { key: "status", label: "Status", width: 10 },
    ],
    run: (from, to) =>
      query<Row>(
        `SELECT n.created_at, s.full_name AS student, n.subject, IF(n.channel='email','Email','WhatsApp') AS channel, n.to_address,
                CASE n.status WHEN 'sent' THEN 'Sent' WHEN 'manual' THEN 'To send' WHEN 'queued' THEN 'Sending' WHEN 'failed' THEN 'Failed' ELSE 'Not sent' END AS status
           FROM notifications n LEFT JOIN students s ON s.id = n.student_id
          WHERE n.channel <> 'inapp' AND n.recipient_type = 'parent' AND n.created_at BETWEEN ? AND ? ORDER BY n.created_at`,
        [from, end(to)]
      ),
  },
  {
    key: "complaints",
    title: "Complaints",
    description: "Every complaint raised by students: category, room, technician, status and how long it took to fix.",
    group: "Complaints & assets",
    range: true,
    columns: [
      { key: "ticket_no", label: "Ticket", width: 14 },
      { key: "created_at", label: "Raised", type: "datetime" },
      { key: "student", label: "Student", width: 22 },
      { key: "room", label: "Room", width: 10 },
      { key: "category", label: "Category", width: 14 },
      { key: "title", label: "Problem", width: 32 },
      { key: "priority", label: "Priority", width: 9 },
      { key: "technician", label: "Technician", width: 20 },
      { key: "status", label: "Status", width: 14 },
      { key: "days", label: "Days to fix", type: "num" },
    ],
    run: (from, to) =>
      query<Row>(
        `SELECT c.ticket_no, c.created_at, s.full_name AS student, r.room_number AS room, COALESCE(mv.label, c.category) AS category, c.title,
                IF(c.priority = 'urgent', 'Urgent', 'Normal') AS priority, t.name AS technician,
                CASE c.status WHEN 'submitted' THEN 'New' WHEN 'in_review' THEN 'Seen' WHEN 'assigned' THEN 'With technician' WHEN 'in_progress' THEN 'Work started'
                  WHEN 'resolved' THEN 'Done (awaiting student)' WHEN 'closed' THEN 'Closed' WHEN 'rejected' THEN 'Rejected' ELSE 'Cancelled' END AS status,
                IF(c.resolved_at IS NULL, NULL, ROUND(TIMESTAMPDIFF(HOUR, c.created_at, c.resolved_at) / 24, 1)) AS days
           FROM complaints c JOIN students s ON s.id = c.student_id LEFT JOIN rooms r ON r.id = c.room_id
           LEFT JOIN technicians t ON t.id = c.technician_id
           LEFT JOIN master_values mv ON mv.type = 'complaint_category' AND mv.code = c.category
          WHERE c.created_at BETWEEN ? AND ? ORDER BY c.created_at`,
        [from, end(to)]
      ),
  },
  {
    key: "assets",
    title: "Asset register",
    description: "Every asset with its number, kind, location, condition and purchase details.",
    group: "Complaints & assets",
    range: false,
    columns: [
      { key: "asset_no", label: "Asset no.", width: 13 },
      { key: "type", label: "Item", width: 22 },
      { key: "category", label: "Category", width: 14 },
      { key: "location", label: "Location", width: 18 },
      { key: "block", label: "Block", width: 18 },
      { key: "status", label: "Condition", width: 13 },
      { key: "purchase_date", label: "Bought", type: "date" },
      { key: "cost", label: "Cost", type: "money", total: true },
      { key: "supplier", label: "Supplier", width: 20 },
    ],
    run: () =>
      query<Row>(
        `SELECT a.asset_no, t.name AS type, COALESCE(mv.label, t.category) AS category,
                COALESCE(pl.name, IF(r.id IS NULL, 'In store', CONCAT('Room ', r.room_number))) AS location, IF(r.id IS NULL, NULL, b.name) AS block,
                CASE a.status WHEN 'in_use' THEN 'In use' WHEN 'in_store' THEN 'In store' WHEN 'repair' THEN 'Under repair' WHEN 'damaged' THEN 'Damaged' ELSE 'Disposed' END AS status,
                a.purchase_date, a.cost, a.supplier
           FROM assets a JOIN asset_types t ON t.id = a.asset_type_id
           LEFT JOIN rooms r ON r.id = a.room_id LEFT JOIN blocks b ON b.id = r.block_id LEFT JOIN places pl ON pl.id = a.place_id
           LEFT JOIN master_values mv ON mv.type = 'asset_category' AND mv.code = t.category
          ORDER BY t.name, a.asset_no`
      ),
  },
];

export const reportByKey = (key: string) => REPORTS.find((r) => r.key === key) ?? null;

/** The report's columns including any added at run time. */
export async function reportColumns(def: ReportDef): Promise<Column[]> {
  return def.extraColumns ? [...def.columns, ...(await def.extraColumns())] : def.columns;
}

export function totals(def: ReportDef, rows: Row[]) {
  const t: Row = {};
  for (const c of def.columns) if (c.total) t[c.key] = rows.reduce((a, r) => a + Number(r[c.key] ?? 0), 0);
  return t;
}

export function defaultRange() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return { from: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`, to: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` };
}

export function validRange(from?: string, to?: string) {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  const def = defaultRange();
  const f = re.test(from ?? "") ? from! : def.from;
  const t = re.test(to ?? "") ? to! : def.to;
  return f <= t ? { from: f, to: t } : { from: t, to: f };
}
