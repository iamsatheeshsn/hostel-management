import nodemailer from "nodemailer";
import { execute, query, queryOne } from "./db";
import { getSettings } from "./settings";

export type NotifyInput = {
  event: string;
  studentId?: number | null;
  toParent?: boolean;
  /** With toParent: only this parent's account (e.g. the parent who asked a question), not just the main contact */
  parentUserId?: number;
  toStudent?: boolean;
  toAdmins?: boolean;
  toWardens?: boolean;
  toStaff?: boolean;
  /** Canteen staff (in-app), e.g. low-stock alerts */
  toCanteen?: boolean;
  subject: string;
  text: string;
  /** The same alert worded for the student ("You missed…"); without it the student gets `subject`/`text`. */
  forStudent?: { subject: string; text: string };
  links?: { parent?: string; student?: string; staff?: string };
  dedupe?: string;
};

export const EVENT_LABEL: Record<string, string> = {
  leave_submitted: "Leave requested",
  leave_approved: "Leave approved",
  leave_rejected: "Leave rejected",
  leave_cancelled: "Leave cancelled",
  extension_requested: "Extension requested",
  extension_approved: "Extension approved",
  extension_rejected: "Extension rejected",
  checked_out: "Left the hostel",
  checked_in: "Returned to the hostel",
  overdue: "Late return",
  absent_night: "Absent at night round",
  missed_meal: "Missed meal",
  complaint_new: "New complaint",
  complaint_update: "Complaint update",
  parent_query: "Question from a parent",
  parent_query_reply: "Reply from the hostel office",
  low_stock: "Low stock",
  test: "Test message",
};

/** How a parent wants optional alerts (parents.alert_channels); the in-app alert is always kept. */
export type AlertChannels = "both" | "whatsapp" | "email";

/** Safety alerts always go by WhatsApp and email, whatever the parent chose. */
export const SAFETY_EVENTS = new Set(["overdue", "absent_night"]);

type Recipient = { type: "parent" | "student" | "admin" | "warden" | "staff" | "canteen"; userId: number | null; email: string | null; whatsapp: string | null; link?: string; channels?: AlertChannels };

/** The screen an alert opens, so it reaches only people whose role may open that screen. */
function alertModule(link: string | undefined): string | null {
  if (!link) return null;
  if (/^\/(admin|warden)\/complaints/.test(link)) return "complaints";
  if (/^\/(admin\/leave|warden\/movement|staff)/.test(link)) return "leave";
  if (/^\/admin\/meals/.test(link)) return "meals";
  if (/^\/admin\/students/.test(link)) return "students";
  if (/^\/canteen\/inventory/.test(link)) return "inventory";
  return null;
}

/**
 * Role check for in-app alerts (RBAC): the built-in Administrator gets every office alert; anyone else
 * only when their role (custom, or the built-in role of their portal) can view the alert's screen.
 * The module name is passed as a query parameter when there is one.
 */
const ROLE_SEES = (module: string | null) =>
  !module
    ? "u.role_id IS NULL" // alerts without a screen go to the built-in roles, as before
    : `((u.role = 'admin' AND u.role_id IS NULL) OR EXISTS (
     SELECT 1 FROM role_permissions rp
      WHERE rp.role_id = COALESCE(u.role_id, (SELECT r.id FROM roles r WHERE r.system_key = u.role))
        AND rp.can_view = 1 AND rp.module = ?))`;

async function recipients(input: NotifyInput): Promise<Recipient[]> {
  const out: Recipient[] = [];
  if (input.studentId && input.toParent) {
    const parents = await query<{ user_id: number | null; email: string | null; whatsapp: string | null; mobile: string; alert_channels: AlertChannels | null }>(
      `SELECT p.user_id, p.email, p.whatsapp, p.mobile, p.alert_channels FROM parents p JOIN student_parents sp ON sp.parent_id = p.id
        WHERE sp.student_id = ? ${input.parentUserId ? "AND p.user_id = ?" : ""} ORDER BY sp.is_primary DESC LIMIT 1`,
      input.parentUserId ? [input.studentId, input.parentUserId] : [input.studentId]
    );
    for (const p of parents) out.push({ type: "parent", userId: p.user_id, email: p.email, whatsapp: p.whatsapp || p.mobile, link: input.links?.parent, channels: p.alert_channels ?? "both" });
  }
  if (input.studentId && input.toStudent) {
    const s = await queryOne<{ user_id: number }>("SELECT user_id FROM students WHERE id = ?", [input.studentId]);
    if (s) out.push({ type: "student", userId: s.user_id, email: null, whatsapp: null, link: input.links?.student });
  }
  if (input.toAdmins) {
    const m = alertModule(input.links?.staff);
    const admins = await query<{ id: number }>(`SELECT u.id FROM users u WHERE u.role = 'admin' AND u.status = 'active' AND ${ROLE_SEES(m)}`, m ? [m] : []);
    admins.forEach((a) => out.push({ type: "admin", userId: a.id, email: null, whatsapp: null, link: input.links?.staff }));
  }
  if (input.toWardens) {
    // The warden of the student's block, or every warden if none is assigned
    const wm = alertModule(input.links?.staff?.replace(/^\/admin\/complaints/, "/warden/complaints"));
    const wardenModule = wm ? [wm] : [];
    const wardens = input.studentId
      ? await query<{ id: number }>(
          `SELECT u.id FROM users u WHERE u.role = 'warden' AND u.status = 'active' AND ${ROLE_SEES(alertModule(input.links?.staff?.replace(/^\/admin\/complaints/, "/warden/complaints")))} AND (
             u.id IN (SELECT b.warden_user_id FROM room_allocations ra JOIN rooms r ON r.id = ra.room_id JOIN blocks b ON b.id = r.block_id
                       WHERE ra.student_id = ? AND ra.end_date IS NULL)
             OR NOT EXISTS (SELECT 1 FROM room_allocations ra JOIN rooms r ON r.id = ra.room_id JOIN blocks b ON b.id = r.block_id
                             WHERE ra.student_id = ? AND ra.end_date IS NULL AND b.warden_user_id IS NOT NULL))`,
          [...wardenModule, input.studentId, input.studentId]
        )
      : await query<{ id: number }>(`SELECT u.id FROM users u WHERE u.role = 'warden' AND u.status = 'active' AND ${ROLE_SEES(alertModule(input.links?.staff?.replace(/^\/admin\/complaints/, "/warden/complaints")))}`, wardenModule);
    wardens.forEach((w) => out.push({ type: "warden", userId: w.id, email: null, whatsapp: null, link: input.links?.staff?.replace(/^\/admin\/complaints/, "/warden/complaints") }));
  }
  if (input.toStaff) {
    const staff = await query<{ id: number }>(`SELECT u.id FROM users u WHERE u.role = 'staff' AND u.status = 'active' AND ${ROLE_SEES("leave")}`, ["leave"]);
    staff.forEach((u) => out.push({ type: "staff", userId: u.id, email: null, whatsapp: null, link: "/staff" }));
  }
  if (input.toCanteen) {
    const m = alertModule(input.links?.staff);
    const cooks = await query<{ id: number }>(`SELECT u.id FROM users u WHERE u.role = 'canteen' AND u.status = 'active' AND ${ROLE_SEES(m)}`, m ? [m] : []);
    cooks.forEach((u) => out.push({ type: "canteen", userId: u.id, email: null, whatsapp: null, link: input.links?.staff }));
  }
  return out;
}

/**
 * The channels a parent's alert goes out on: what the parent chose (WhatsApp, email or both), except
 * safety alerts, which always use both. If the chosen channel has no address, the other one is used.
 */
export function parentChannels(event: string, pref: AlertChannels | undefined, has: { email: boolean; whatsapp: boolean }) {
  const want = SAFETY_EVENTS.has(event) ? "both" : (pref ?? "both");
  let email = want !== "whatsapp" && has.email;
  let whatsapp = want !== "email" && has.whatsapp;
  if (!email && !whatsapp) {
    email = has.email;
    whatsapp = has.whatsapp;
  }
  return { email, whatsapp };
}

/** Records the alert for every recipient and channel, then sends what can be sent automatically. */
export async function notify(input: NotifyInput) {
  const settings = await getSettings();
  const waMode = settings.whatsapp_mode || "click_to_chat";
  const list = await recipients(input);
  let created = 0;
  for (const r of list) {
    const rows: { channel: "email" | "whatsapp" | "inapp"; to: string | null; status: string }[] = [];
    if (r.userId) rows.push({ channel: "inapp", to: null, status: "sent" });
    if (r.type === "parent") {
      const ch = parentChannels(input.event, r.channels, { email: !!r.email, whatsapp: !!r.whatsapp && waMode !== "off" });
      if (ch.email && r.email) rows.push({ channel: "email", to: r.email, status: "queued" });
      if (ch.whatsapp && r.whatsapp) rows.push({ channel: "whatsapp", to: r.whatsapp, status: waMode === "api" ? "queued" : "manual" });
    }
    const msg = r.type === "student" && input.forStudent ? input.forStudent : input;
    for (const row of rows) {
      const key = input.dedupe ? `${input.dedupe}:${r.type}:${r.userId ?? row.to}:${row.channel}`.slice(0, 120) : null;
      const res = await execute(
        `INSERT IGNORE INTO notifications (event, student_id, recipient_type, recipient_user_id, channel, to_address, subject, body, link, status, sent_at, dedupe_key)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [input.event, input.studentId ?? null, r.type, r.userId, row.channel, row.to, msg.subject.slice(0, 200), msg.text, r.link ?? null, row.status, row.status === "sent" ? new Date() : null, key]
      );
      created += res.affectedRows;
    }
  }
  if (created) void processQueue().catch((e) => console.error("[notify] queue error", e));
  return created;
}

// ---------- Sending ----------

let transporter: nodemailer.Transporter | null = null;
function mailer() {
  if (!process.env.SMTP_HOST) return null;
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
  });
  return transporter;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** "Address · Phone · Email" from Admin > Settings (ST-01), or "" when none is set. */
export function officeContact(settings: Record<string, string>) {
  return [settings.college_address, settings.college_phone, settings.college_email].map((x) => (x ?? "").trim()).filter(Boolean).join(" · ");
}

export function emailHtml(college: string, subject: string, body: string, link?: string | null, contact?: string) {
  const base = process.env.APP_URL || "";
  return `<!doctype html><html><body style="margin:0;background:#f5f3ee;font-family:Segoe UI,Arial,sans-serif;color:#1a2421">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
  <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #e6e2d8">
    <tr><td style="background:#0d1b18;padding:20px 28px;color:#fff"><b style="font-size:17px">${esc(college)}</b><br><span style="color:#a9bdb7;font-size:12px">Hostel update</span></td></tr>
    <tr><td style="padding:28px">
      <h1 style="margin:0 0 12px;font-size:20px;color:#0d1b18">${esc(subject)}</h1>
      <p style="margin:0;font-size:15px;line-height:1.6;white-space:pre-line">${esc(body)}</p>
      ${link && base ? `<p style="margin:24px 0 0"><a href="${esc(base + link)}" style="background:#157256;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:600;font-size:14px">Open the parent app</a></p>` : ""}
    </td></tr>
    <tr><td style="padding:16px 28px;border-top:1px solid #e6e2d8;color:#6a746f;font-size:12px">This is an automatic message from the hostel office. Please do not reply to this email.${contact ? `<br>Hostel office: ${esc(contact)}` : ""}</td></tr>
  </table></td></tr></table></body></html>`;
}

/**
 * Sends one email straight away (not through the alert queue), e.g. a complaint forwarded to a
 * technician with its photos attached. Never throws: returns what happened.
 */
export async function sendEmailNow(opts: {
  to: string;
  subject: string;
  text: string;
  replyTo?: string | null;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
}): Promise<{ status: "sent" | "not_set_up" | "failed"; error?: string }> {
  const t = mailer();
  if (!t) return { status: "not_set_up", error: "Email is not set up yet (add SMTP settings to .env.local)" };
  try {
    const settings = await getSettings();
    await t.sendMail({
      from: process.env.MAIL_FROM || `Hostel <no-reply@localhost>`,
      to: opts.to,
      replyTo: opts.replyTo || undefined,
      subject: opts.subject,
      text: opts.text,
      html: emailHtml(settings.college_name || "College Hostel", opts.subject, opts.text, null, officeContact(settings)),
      attachments: opts.attachments,
    });
    return { status: "sent" };
  } catch (err) {
    return { status: "failed", error: (err as Error).message.slice(0, 200) };
  }
}

async function sendEmail(n: { to_address: string; subject: string; body: string; link: string | null }, college: string, contact?: string) {
  const t = mailer();
  if (!t) return { status: "skipped" as const, error: "Email is not set up yet (add SMTP settings to .env.local)" };
  await t.sendMail({
    from: process.env.MAIL_FROM || `Hostel <no-reply@localhost>`,
    to: n.to_address,
    subject: n.subject,
    text: n.body,
    html: emailHtml(college, n.subject, n.body, n.link, contact),
  });
  return { status: "sent" as const };
}

async function sendWhatsApp(n: { to_address: string; body: string }, template: string) {
  const token = process.env.WHATSAPP_API_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) return { status: "skipped" as const, error: "WhatsApp API is not set up (token / phone number ID missing)" };
  // Business-initiated messages must use a pre-approved template; ours has one text variable.
  const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: `91${n.to_address.replace(/\D/g, "").slice(-10)}`,
      type: "template",
      template: { name: template, language: { code: "en" }, components: [{ type: "body", parameters: [{ type: "text", text: n.body.slice(0, 1000) }] }] },
    }),
  });
  if (!res.ok) throw new Error(`WhatsApp API ${res.status}: ${(await res.text()).slice(0, 150)}`);
  return { status: "sent" as const };
}

const g = globalThis as unknown as { __hmsQueueBusy?: boolean };

/** Sends queued emails / API WhatsApp messages. Safe to call often. */
export async function processQueue() {
  if (g.__hmsQueueBusy) return;
  g.__hmsQueueBusy = true;
  try {
    const settings = await getSettings();
    const rows = await query<{ id: number; channel: string; to_address: string; subject: string; body: string; link: string | null; attempts: number }>(
      "SELECT id, channel, to_address, subject, body, link, attempts FROM notifications WHERE status = 'queued' AND attempts < 3 ORDER BY id LIMIT 25"
    );
    for (const n of rows) {
      try {
        const r = n.channel === "email" ? await sendEmail(n, settings.college_name || "Hostel", officeContact(settings)) : await sendWhatsApp(n, settings.whatsapp_template || "hostel_alert");
        await execute("UPDATE notifications SET status = ?, error = ?, attempts = attempts + 1, sent_at = IF(? = 'sent', NOW(), sent_at) WHERE id = ?", [r.status, "error" in r ? (r.error ?? null) : null, r.status, n.id]);
      } catch (err) {
        const msg = (err instanceof Error ? err.message : String(err)).slice(0, 250);
        await execute("UPDATE notifications SET status = IF(attempts + 1 >= 3, 'failed', 'queued'), error = ?, attempts = attempts + 1 WHERE id = ?", [msg, n.id]);
      }
    }
  } finally {
    g.__hmsQueueBusy = false;
  }
}

/** Unread in-app alerts for a user. */
export async function unreadCount(userId: number) {
  const r = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM notifications WHERE recipient_user_id = ? AND channel = 'inapp' AND read_at IS NULL", [userId]);
  return r?.n ?? 0;
}

/** wa.me click-to-chat link with the message already typed. */
export function waLink(to: string, text: string) {
  return `https://wa.me/91${to.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(text)}`;
}
