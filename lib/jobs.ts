// Background checks that run every minute inside the Next.js server (see instrumentation.ts).
import { execute, query } from "./db";
import { formatTime, getMeals, hhmm, localDate } from "./meals";
import { notify, processQueue } from "./notify";
import { getSettings } from "./settings";
import { fmtDT } from "./leave";
import { runBackup } from "./backup";
import { audit } from "./audit";
import { autoCloseComplaints } from "./complaints";
import { qty, stockLevels, stockStatus } from "./inventory";

async function once(key: string) {
  const r = await execute("INSERT IGNORE INTO job_runs (job_key) VALUES (?)", [key]);
  return r.affectedRows === 1;
}

/** After each meal's serving window ends, tell parents about booked-but-missed meals. */
export async function missedMealCheck(now = new Date()) {
  const settings = await getSettings();
  const mode = settings.notify_missed_meal || "instant";
  const date = localDate(now);
  const t = hhmm(now);
  const meals = await getMeals();
  const ended = meals.filter((m) => t >= m.end_time);

  if (mode === "instant") {
    for (const m of ended) {
      if (!(await once(`missed:${date}:${m.code}`))) continue;
      const missed = await query<{ id: number; full_name: string }>(
        `SELECT s.id, s.full_name FROM meal_availability ma JOIN students s ON s.id = ma.student_id
          LEFT JOIN meal_servings ms ON ms.student_id = ma.student_id AND ms.meal_date = ma.meal_date AND ms.meal_code = ma.meal_code
          WHERE ma.meal_date = ? AND ma.meal_code = ? AND ma.available = 1 AND ms.id IS NULL AND s.status = 'active' AND s.out_since IS NULL`,
        [date, m.code]
      );
      for (const s of missed) {
        await notify({
          event: "missed_meal",
          studentId: s.id,
          toParent: true,
          toStudent: true,
          subject: `${s.full_name} missed ${m.name.toLowerCase()} today`,
          text: `${s.full_name} was booked for ${m.name.toLowerCase()} today (${formatTime(m.start_time)} – ${formatTime(m.end_time)}) but did not take it.`,
          forStudent: {
            subject: `You missed ${m.name.toLowerCase()} today`,
            text: `You were booked for ${m.name.toLowerCase()} today (${formatTime(m.start_time)} – ${formatTime(m.end_time)}) but did not take it. Your parent has been told.\nIf you won't eat a meal, switch it off in the app before the cut-off.`,
          },
          links: { parent: "/parent", student: "/student/meals" },
          dedupe: `missed:${s.id}:${date}:${m.code}`,
        });
      }
    }
  } else if (mode === "digest" && ended.length === meals.length) {
    if (!(await once(`missed-digest:${date}`))) return;
    const rows = await query<{ id: number; full_name: string; meals: string }>(
      `SELECT s.id, s.full_name, GROUP_CONCAT(mt.name ORDER BY mt.sort_order SEPARATOR ', ') AS meals
         FROM meal_availability ma JOIN students s ON s.id = ma.student_id JOIN meal_types mt ON mt.code = ma.meal_code
         LEFT JOIN meal_servings ms ON ms.student_id = ma.student_id AND ms.meal_date = ma.meal_date AND ms.meal_code = ma.meal_code
        WHERE ma.meal_date = ? AND ma.available = 1 AND ms.id IS NULL AND s.status = 'active' AND s.out_since IS NULL
        GROUP BY s.id`,
      [date]
    );
    for (const s of rows) {
      await notify({
        event: "missed_meal",
        studentId: s.id,
        toParent: true,
        toStudent: true,
        subject: `${s.full_name} missed meals today`,
        text: `Today ${s.full_name} was booked for, but did not take: ${s.meals}.`,
        forStudent: {
          subject: "You missed meals today",
          text: `Today you were booked for, but did not take: ${s.meals}. Your parent has been told.\nIf you won't eat a meal, switch it off in the app before the cut-off.`,
        },
        links: { parent: "/parent", student: "/student/meals" },
        dedupe: `missed-digest:${s.id}:${date}`,
      });
    }
  }
}

/** Students out on leave past their return time + grace period. */
export async function overdueCheck() {
  const settings = await getSettings();
  if (settings.notify_overdue === "0") return;
  const grace = Number(settings.leave_grace_minutes) || 60;
  const rows = await query<{ student_id: number; full_name: string; leave_id: number; to_at: string }>(
    `SELECT s.id AS student_id, s.full_name, l.id AS leave_id, l.to_at
       FROM students s
       JOIN movements m ON m.id = (SELECT id FROM movements WHERE student_id = s.id AND direction = 'out' ORDER BY moved_at DESC, id DESC LIMIT 1)
       JOIN leave_requests l ON l.id = m.leave_id
      WHERE s.out_since IS NOT NULL AND l.to_at + INTERVAL ? MINUTE < NOW()`,
    [grace]
  );
  for (const r of rows) {
    await notify({
      event: "overdue",
      studentId: r.student_id,
      toParent: true,
      toAdmins: true,
      toWardens: true,
      toStaff: true,
      subject: `${r.full_name} has not returned yet`,
      text: `${r.full_name} was due back at the hostel by ${fmtDT(r.to_at)} but has not checked in. Please contact the hostel office.`,
      links: { parent: "/parent", staff: "/admin/leave?tab=out" },
      dedupe: `overdue:${r.leave_id}:${r.to_at}`,
    });
  }
}

/** Nightly backup after 2 AM, once per day. */
export async function nightlyBackup(now = new Date()) {
  // No mysqldump or lasting disk on Vercel: use the database provider's backups there
  if (process.env.BACKUP_DISABLED === "1" || process.env.VERCEL || now.getHours() < 2) return;
  if (!(await once(`backup:${localDate(now)}`))) return;
  try {
    const name = await runBackup("auto");
    await audit(null, "create", "backup", name, { auto: true });
  } catch (e) {
    console.error("[backup]", e);
    await audit(null, "failed", "backup", null, { error: e instanceof Error ? e.message.slice(0, 200) : String(e) });
  }
}

/**
 * IN-10: when an item's stock falls to or below its minimum level, tell the canteen and the office
 * (in-app). Each item is reported at most once a day; items that run low together share one alert.
 */
export async function lowStockCheck(now = new Date()) {
  const date = localDate(now);
  const low = (await stockLevels()).filter((i) => Number(i.min_stock) > 0 && stockStatus({ stock: Number(i.stock), min_stock: Number(i.min_stock) }) !== "ok");
  const fresh: typeof low = [];
  for (const i of low) if (await once(`low-stock:${date}:${i.id}`)) fresh.push(i);
  if (!fresh.length) return;
  const out = fresh.filter((i) => Number(i.stock) <= 0);
  const line = (i: (typeof fresh)[number]) => `• ${i.name}: ${Number(i.stock) <= 0 ? "out of stock" : `${qty(i.stock, i.unit)} left`} (minimum ${qty(i.min_stock, i.unit)})`;
  await notify({
    event: "low_stock",
    toCanteen: true,
    toAdmins: true,
    subject:
      fresh.length === 1
        ? `${fresh[0].name} is ${Number(fresh[0].stock) <= 0 ? "out of stock" : "running low"}`
        : `${fresh.length} items are running low${out.length ? ` (${out.length} out of stock)` : ""}`,
    text: ["These items are at or below their minimum stock:", ...fresh.map(line), "", "Plan a purchase in Inventory."].join("\n"),
    links: { staff: "/canteen/inventory" },
    dedupe: `low-stock:${date}:${fresh.map((i) => i.id).join(",")}`.slice(0, 100),
  });
}

/** Closes complaints the student never confirmed, once an hour. */
async function complaintAutoClose(now = new Date()) {
  if (!(await once(`complaint-close:${localDate(now)}:${now.getHours()}`))) return;
  await autoCloseComplaints();
}

export async function runJobs() {
  await processQueue();
  await complaintAutoClose().catch((e) => console.error("[complaints]", e));
  await missedMealCheck();
  await overdueCheck();
  await nightlyBackup();
  await lowStockCheck().catch((e) => console.error("[low-stock]", e));
}

const g = globalThis as unknown as { __hmsJobs?: NodeJS.Timeout; __hmsJobBusy?: boolean };

/**
 * On serverless hosting (Vercel) there is no always-running server, so the checks run after
 * page requests instead: at most once a minute across all servers (the job_runs table decides).
 */
export async function tickJobs(now = new Date()) {
  const minute = `${localDate(now)} ${hhmm(now)}`;
  if (!(await once(`tick:${minute}`))) return;
  // Keep job_runs small: the per-minute markers are only needed for today
  if (now.getMinutes() === 0) await execute("DELETE FROM job_runs WHERE job_key LIKE 'tick:%' AND job_key < ?", [`tick:${localDate(now)}`]);
  await runJobs();
}

export function startJobs() {
  if (g.__hmsJobs || process.env.HMS_DISABLE_JOBS === "1" || process.env.VERCEL) return;
  const tick = async () => {
    if (g.__hmsJobBusy) return;
    g.__hmsJobBusy = true;
    try {
      await runJobs();
    } catch (e) {
      console.error("[jobs]", e);
    } finally {
      g.__hmsJobBusy = false;
    }
  };
  g.__hmsJobs = setInterval(tick, 60_000);
  setTimeout(tick, 5_000);
  console.log("[jobs] background checks started (every 60 s)");
}
