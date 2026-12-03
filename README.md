# Hostel Management System

A hostel management application for a single college: rooms, student leave and movement, food headcount, QR-based meal serving, canteen stock, food waste, and parent alerts.

- **Web application** for Admin, Warden, Canteen staff, Hostel staff and Asset managers
- **Progressive Web Apps (PWAs)** for Students and Parents
- Built for **one institution**, self-hosted (not SaaS)

> **Status: all five phases built.** Rooms, students (incl. Excel import), staff, night headcount, student app (PWA) with rotating meal QR, canteen scanner, inventory, food waste, leave and check-in / out, parent portal, alerts (email + WhatsApp), reports with Excel / PDF export, activity log and automatic backups. Added since: complaint ticketing (student → warden → technician by email → done with photos → student confirms), Asset Desk (numbered assets in rooms and the kitchen, with QR labels) and student photos on the meal scanner.
> Related documents:
> - [docs/Hostel_Management_System_Feature_Document.docx](docs/Hostel_Management_System_Feature_Document.docx): detailed technical feature specification (v1.4)
> - [docs/Hostel_Management_System_Modules.docx](docs/Hostel_Management_System_Modules.docx): simple module list for the client

## Quick Start

Requirements: Node.js LTS, and MySQL / MariaDB running (XAMPP is fine).

```bash
npm install
cp .env.example .env.local     # fill AUTH_SECRET, QR_MASTER_KEY, SEED_ADMIN_PASSWORD
npm run db:migrate             # creates the hostel_management database and tables
npm run db:seed                # creates the admin account
npm run db:seed -- --demo      # optional: sample blocks, rooms, staff, 36 students
npm run db:seed-meals          # optional: a week of demo meal bookings and servings
npm run db:seed-inventory      # optional: demo items, suppliers, purchases with PDF bills, menu, waste
npm run db:seed-leave          # optional: demo leave requests, students out, past trips
npm run db:seed-assets         # optional: ~1,000 numbered assets, technicians, sample complaints
npm run db:seed-photos         # optional: photos for every demo student, parent and staff member (from db/demo-photos)
npm run dev                    # http://localhost:3000
```

Open `/login` and pick a portal, or go straight to `/login/admin` and sign in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `.env.local`. Demo staff, student and parent accounts use `SEED_DEMO_PASSWORD` (written to `.env.local` by the demo seed).

### What the system does

| Area | Features |
|---|---|
| Login | A separate themed sign-in page per portal (`/login/admin`, `/login/warden`, `/login/canteen`, `/login/staff`, `/login/asset`, `/login/student`, `/login/parent`) plus a portal chooser at `/login`; an account can only sign in on its own portal's page (others are pointed to the right one); signing out returns to that portal's page; **you stay signed in until you press Sign out** (the session is renewed while the app is used; a deactivated account is signed out at its next page), lockout after 5 failed attempts, a Google reCAPTCHA "I'm not a robot" check on every sign-in page except the student and parent apps (only student / parent accounts can sign in there; on when `RECAPTCHA_SITE_KEY` and `RECAPTCHA_SECRET_KEY` are set), change password; the office resets student and parent app passwords on the student's page (App sign-in card), and anyone signing in with a temporary password must choose their own first (`/welcome/password`) |
| Admin dashboard | Residents, occupied / vacant beds, unavailable rooms, occupancy per block, students waiting for a room, recent room activity |
| Hostel setup | Blocks (boys / girls / mixed) with floors, warden assignment, bulk room creation, add floors |
| Rooms & allocation | Colour-coded room board per block and floor, room page with beds, allocate a waiting student to a free bed, release a bed, change capacity (1–3), type and status |
| Students | List with tabs and search, add / edit with parent details (siblings share one parent account), profile with room and history, allocate / transfer, mark as left hostel, re-admit |
| Staff & users | Add staff accounts with a role, change an account's role, reset password (temporary password shown once), activate / deactivate |
| Roles & permissions (RBAC) | On the Staff & users page: the built-in roles (Administrator, Warden, Canteen staff, Hostel staff, Asset manager) and custom roles (for example Accountant) that sign in through one of the staff portals. A permission matrix sets **View / Add / Edit / Delete for every screen**; menus, pages, buttons and server actions all follow it, and a refused screen or change shows a clear notice. The Administrator role always has full access and is the only one that can manage roles. Every change is in the Activity log |
| Night headcount (warden) | Room-by-room round on the phone: present / absent tonight and tomorrow's Breakfast, Lunch, Evening Snacks, Dinner; "Save & next room"; locks at the cut-off time (admin can still edit) |
| Student app (PWA) | Installable from `/student` or its sign-in page `/login/student` (which is part of the app, with an "Install" button on Android / Chrome and Add-to-Home-Screen steps on iPhone; signing out stays inside the app); home with today's meals and tomorrow's booking (students can pre-mark before the round), live meal QR that changes every 10 s, 14-day meal history, profile with roommates and password change |
| Canteen | Today's booked vs served per meal, tomorrow's headcount with veg / non-veg; scanner with camera QR reading, automatic meal detection, served / served again (repeat serving) / just served / not booked / rejected screens, "serve as extra", manual search fallback, live counters |
| Admin meals | Meals report per day (booked, served, extras, missed), missed list, manual / extra entries, tonight's absences; settings for meal timings, cut-off and student pre-marking; reset a student's QR phone |
| Inventory | Stock dashboard by category with low / out-of-stock alerts and "days since bought" for perishables; purchases with several items, auto-filled last rate, **bill photo / PDF upload** (or "no bill" with a reason); admin verification; monthly spend by category; issue to kitchen per meal; spoiled / damaged / expired / count adjustments; full stock history per item; items and suppliers |
| Food waste | Weekly menu; per-meal entry of prepared vs used kg per dish (pre-filled from the menu) with reason; plate waste; dashboard with today / 7-day totals, week-on-week change, grams wasted per student, 14-day chart by meal, most-wasted dishes and reasons |
| Leave & movement | Student requests leave in the app (type, dates, reason, destination); parent told at once; admin approves / rejects with a note; meals in the leave window cancelled automatically; extensions; warden / hostel staff / admin check-out and check-in with times; unplanned exits; "outside now" board with late-return flag; early return re-books remaining meals |
| Parent app (PWA) | Installable from `/parent` or its sign-in page `/login/parent` (part of the app, with an "Install" button on Android / Chrome and Add-to-Home-Screen steps on iPhone; installs as "C.A.T Parent" with shortcuts to Leave, Meals and Alerts, and keeps the last pages for offline use). Built like the student app: phone-app screens with large titles, a floating tab bar (Home, Leave, Meals, Alerts with unread count, Profile) and an app-style sign-in page. Child's status (in hostel / away since…), room and warden call button, today's meals, Leave screen (in the hostel / away now, totals with on-time returns, current leave with progress steps and an "I'm aware" button, a month-by-month timeline of past leave with actual out / back times, a how-leave-works guide with the warden's contact), in/out history, Meals screen (14-day summary with this week against last week, today's meals as tiles, a ring per meal with the most-missed tip, a day-by-day grid with one row per meal), Alerts screen (tiles per kind of alert with counts and new badges that filter the list, new alerts on top with Mark all read, older ones as a day-by-day timeline); Profile screen (parent card with photo, mobile and WhatsApp; Leave / Meals / Alerts shortcuts; a card per child with quick links and the warden's number; where alerts reach you; photo, password and home-screen settings that open in place; sign out); switch between children |
| Alerts | Email (automatic, via SMTP), WhatsApp (click-to-chat queue with one-tap Send, or automatic through the Business API), in-app bell for admin / warden / hostel staff / parent / student. Events: leave requested / decided / extended, left / returned, late return, absent at night round, missed meal (after each meal or one daily summary). Message log with retry; settings for every alert |
| Reports | 11 reports (room occupancy, student directory, leave & movement, daily meal attendance, meal attendance by student for mess bills, food waste, stock summary, purchase register, messages to parents, complaints, asset register) with date presets, totals, **Excel download** and **Print / Save as PDF** |
| Student import | Excel template with drop-down lists; upload shows every row as Ready or with its problems (format, duplicates in the file or already in the hostel) before importing; logins created automatically |
| Masters | Editable lists used by every form, check and report: courses, departments, item categories, units, waste reasons, leave types, leaving reasons. Add, rename (updates existing records), reorder, switch off; values in use can't be deleted. **New master lists** can be created (name, group, description) with their own values, and optionally shown on the student form as an extra drop-down (optionally required), saved per student, shown on the profile, included as columns in the Student directory report (screen and Excel) and in the Excel import template (with drop-downs and checks). Links to the other master screens (blocks & rooms, items, suppliers, meal timings, staff) |
| Complaints | Ticketing in the student app: kind of problem (Electrical, Plumbing, Furniture, Cleaning, Internet, Other: editable in Masters), title and details, **which item** in the room (from its asset number), own room or another place, urgent flag, up to 3 photos from the camera or gallery; ticket number `CMP-2026-0001`. Admin and the block's warden get an alert and an inbox (New / In progress / Waiting for student / Closed, filters, urgent first). Steps: **Mark as seen**, **Forward to technician** (picked from a list, matching trade first; sends an **email with the details and the student's photos attached**; if email isn't set up the step is still saved and the page offers WhatsApp / email-app / call buttons with the message ready), **Work started**, **Mark as done** with a note and **photos of the finished work**, or Reject with a reason. The status changes at each step, every step is on a timeline (who, when, note, email sent or not); admin and warden can also add comments without changing the status, either a message to the student (with an alert) or a staff-only note and the student is alerted. The student taps **Fixed** (closes) or **Not fixed** (reopens with a reason); unanswered tickets close by themselves after 3 days (`complaint_autoclose_days`). Wardens see only their own blocks and common areas. Technicians list (name, trade, email, mobile) under Complaints → Technicians |
| Asset Desk | Own portal for the asset manager at `/login/asset` (admins can open it too). Asset types with a number prefix (Study chair `CHR`, Steel plate `PLT`…) and places (Kitchen, Dining hall, Store room, Office). **Add many at once** ("120 plates to the Kitchen") and each gets its own number (`PLT-00001` to `PLT-00120`), assigned to a room, a place or the store. Register with search, filters, status tabs (in use, in store, under repair, damaged, disposed) and multi-select move; asset page with details, status, move and full history, plus complaints about it; locations page with counts for every room and place; **printable QR labels**. Room pages in the admin and staff portals list the assets in the room. Reports: Asset register, Complaints |
| Profile photos | Every user has a photo shown in the top bar and next to their name. Admins, wardens, canteen staff, hostel staff, asset managers and parents upload or change their own on **My account** (preview, Change, Undo, Remove). The hostel office can also set any staff member's photo (Staff & Users, also when adding the account) and each parent's photo (on the student profile). Parent photos appear on the student profiles; the warden's photo appears on the student and parent home pages. Parent photos are visible only to the parent, the office, wardens, hostel staff and their own children. Demo photos are AI-generated faces, not real people |
| Student photos | Uploaded by the hostel office on the Add / Edit student form (JPG / PNG / WebP, checked by content). Shown **large on the canteen scanner after every scan** so staff can check the face, and on student lists and profiles, the student's ID card and meal ticket, and the parent home. Served only to staff, the student and their parent |
| Hostel staff (Staff Desk) | Gate check-out / check-in for students on approved leave, unplanned exits, "outside now" board with late returns; read-only students (profile, parents, room, in/out and leave history) and rooms; WhatsApp-to-send queue for parent alerts; late-return alerts in their bell |
| Colourful portals | Admin, warden, canteen, staff and asset portals: gradient sidebar in each portal's colours with a different colour per menu icon and a gradient active item, multicolour strip on the top bar, soft colour glow behind pages, multicolour mesh banners on home pages, gradient stat tiles, colour-coded meals (breakfast amber, lunch green, snacks pink, dinner indigo), tinted card and table headers, gradient avatars |
| Student app design | Built like a phone app ("Aurora") at full size (the compact 87.5% layout is for the staff portals only); the space under each screen matches the tab bar, so content ends just above it: aurora glow and large titles, a floating dark tab bar with a raised Meal QR button, screens that slide in; Home with a live meal card (countdown and progress), quick actions, leave status, today's meals as a timeline, tomorrow's booking as toggle tiles and a room card; Meal QR as a boarding-pass ticket; meal history with an attendance ring; leave with a status tracker and type chips; Profile as a student ID card with settings-style rows. On a computer it shows in a phone-width column |
| Themes | Every portal has its own colour theme, used on its sign-in page and throughout the portal: Admin emerald & gold, Warden midnight indigo & amber, Canteen espresso, tomato & turmeric, Hostel staff ocean teal & coral, Asset Desk slate & copper, Student aurora violet & lime, Parent dawn blue & rose |
| Paging | Every growing list is split into pages with "Showing 16–30 of 135", numbered page links (Previous / Page x of y on phones), and keeps the current search, tab and filters: students, activity log, leave (to decide, upcoming, history), message log, WhatsApp to send, alerts, staff, meal details, stock, items, suppliers, purchases, item stock history, gate lists (leaving / outside now), and student and parent leave history |
| Delete confirmation | Every delete or remove button asks for confirmation in a popup first: purchases, master values and lists, purchase / issue / waste lines, attached bills, dismissing a WhatsApp message, cancelling a leave request, unlinking a QR phone, deactivating a user |
| Activity log | Every change with who, when and what, filterable by type, person and date range, with links to the record; a Sign-ins tab lists every sign-in attempt with IP, device and result |
| Backups | Automatic nightly backup (database + uploaded files) after 2 AM, "Back up now" button, newest 14 kept, database file download, restore steps |
| Rules enforced | Stock can't go below zero (issues and adjustments are checked inside a locked transaction), wasted can't exceed prepared, bills are checked by file content and served only to canteen / admin, one serve per student per meal, QR valid only for ~30–60 s and only from the linked phone, max 3 per room, one active bed per student, block gender matches student, rooms under maintenance can't be allocated, capacity can't drop below occupied beds, every change audit-logged |

The app is branded for the **College of Architecture Trivandrum (C.A.T)**: the name and logo are in `lib/brand.ts` and `public/brand/`. The college name used in e-mails and labels, meal timings and cut-off are in **Admin → Settings**.

> **Email:** set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `MAIL_FROM` in `.env.local` and restart. Until then, emails are kept in **Notifications → Message log** as "Not sent" and can be retried. Set `APP_URL` so the button in emails points to the right address.
> **WhatsApp:** at launch use *click-to-chat* (free). For automatic sending choose *API* in Settings, set `WHATSAPP_API_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`, and get a template approved by Meta with one body variable (default name `hostel_alert`).
> **Backups:** set `MYSQLDUMP_PATH` (on XAMPP: `C:/xampp/mysql/bin/mysqldump.exe`). Backups go to `BACKUP_DIR` (default `./backups`); keep a copy on another machine too.
> **Background checks** (sending queued alerts, missed meals, late returns, closing complaints the student never confirmed) run every minute inside the server, started from `instrumentation.ts`. Set `HMS_DISABLE_JOBS=1` on any extra server so they run only once.

> **Phones on the hostel Wi-Fi:** the camera scanner and the "install app" prompt only work over **HTTPS** (or on `localhost`). For real use, serve the app with an HTTPS certificate. The meal QR itself still works over plain HTTP.

---

## Table of Contents

- [Users & Portals](#users--portals)
- [Technology Stack](#technology-stack)
- [Modules](#modules)
- [QR Meal Verification Design](#qr-meal-verification-design)
- [Notifications](#notifications)
- [Key Business Rules](#key-business-rules)
- [Database Tables](#database-tables)
- [Project Structure](#project-structure)
- [Configuration](#configuration)
- [Implementation Phases](#implementation-phases)
- [Open Points](#open-points)

---

## Users & Portals

| Role | Access | Main responsibilities |
|---|---|---|
| Admin | Web (desktop) | Hostel setup, students, room allocation, leave approval, users, settings, reports |
| Warden | Web (mobile-optimised) | Nightly room round: room presence and next-day meal availability; check-out / check-in; complaints from their blocks |
| Hostel Staff | Web (desktop / mobile) | Gate check-out / check-in, view students and rooms (read-only), send WhatsApp alerts to parents |
| Asset Manager | Web (desktop / mobile) | Asset register: add numbered assets to rooms and the kitchen, move them, mark repair / damaged, print labels |
| Canteen Staff | Web (tablet / mobile) | Purchases with bill upload, stock, production & waste entry, QR scanning at the counter |
| Student | **PWA** (installable) | Meal QR, meal history, leave requests, room info, notices, feedback |
| Parent | **PWA** (installable; also works in any browser) | Child's leave requests & approvals, in/out times, meal attendance, alerts |

---

## Technology Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | **Next.js** (App Router) + React + TypeScript | One codebase for all portals, the student PWA and the API (Route Handlers / Server Actions) |
| Database | **MySQL 8** (InnoDB) | XAMPP MySQL for local development |
| Database access | **mysql2** (plain SQL, no ORM) | Connection pool, parameterised queries only, transactions for stock and meal-serve updates |
| Migrations | Versioned SQL files (`001_create_users.sql`, …) | Applied by a small Node script, tracked in a `schema_migrations` table |
| Auth | Signed-cookie sessions (jose) + bcrypt | Role-based access (admin, warden, canteen, staff, asset, student, parent), per-portal sign-in pages, HTTP-only cookies, login lockout; email OTP later |
| UI | Tailwind CSS + shadcn/ui, Recharts | Responsive layouts and dashboard charts |
| PWA (students and parents) | One service worker (`public/sw.js`) registered for the site but handling only `/student/*`, `/parent/*`, `/login/student` and `/login/parent`; a Web App Manifest per app (`student.webmanifest`, `parent.webmanifest`) with scope `/`; Web Push (VAPID) later | Installable, offline shell including the sign-in pages |
| QR | `qrcode` (generate), `html5-qrcode` / ZXing (scan) | QR generated on the student's phone, scanned by the counter device camera |
| Background jobs | node-cron | Headcount cut-off, missed-meal detection, overdue alerts, notification queue |
| Email | Nodemailer over SMTP | Always automatic |
| WhatsApp | **Optional, switchable** | Click-to-chat (`wa.me`) at launch; WhatsApp Business Platform API can be enabled later |
| File storage | **Local server disk** | Private `storage/uploads/` outside the public folder; served only via authenticated routes |
| Reports | ExcelJS, server-side PDF | Export of all reports |
| Hosting | Node.js LTS, PM2, Nginx, HTTPS | HTTPS is required for the PWA and the camera scanner |

---

## Modules

### 1. Login & User Accounts
- Separate themed sign-in page per portal (Admin, Warden, Canteen, Hostel Staff, Student, Parent) with role-specific dashboards
- Admin manages Warden, Canteen and Hostel Staff accounts
- Student and parent accounts auto-created when a student is registered; one parent can be linked to several children
- Forgot / reset password via email OTP (WhatsApp OTP when the API is enabled)
- Student account bound to one registered device; device change needs admin approval
- Session timeout, login lockout, password policy

### 2. Hostel & Room Setup
- Blocks, floors, rooms (number, type, status: Active / Maintenance / Blocked)
- Room capacity **maximum 3**; bed slots auto-generated
- Bulk room creation / Excel import
- Warden assignment per block or floor

### 3. Student Records
- Profile: name, roll no., course, year, mobile, email, address, photo, documents
- Parent details: name, relation, mobile, **WhatsApp number**, email
- Mobile and email unique per student (used to derive the QR secret)
- Veg / non-veg preference, allergies, diet notes
- Bulk import from Excel / CSV
- Status: Active, On Leave, Vacated, Suspended
- Student 360° view (room, leave, movement, meals, alerts)

### 4. Room Allocation
- Allocate room / bed; capacity enforced (max 3 active occupants)
- Transfer, swap, re-admission
- **Vacate**: exit date, reason, inspection remarks; bed released, meals stopped, logins deactivated
- Occupancy board (empty / partial / full / maintenance), vacancy list, allocation history

### 5. Leave & In/Out Tracking
- Student submits leave from the PWA ("going home"), with dates, reason and destination
- Parent notified and can view the request in the parent app (optional parent acknowledgement)
- Admin approves / rejects; student and parent notified
- Approved leave auto-marks meals as **not available** for the leave period
- Warden / Admin records **check-out** and **check-in** date-time; parent notified
- Students-out board, overdue-return alerts, leave extension / cancellation, movement history

### 6. Food Management: Nightly Meal Headcount
- Warden's room-by-room round on mobile; students shown with photos
- Mark **present / absent in room**
- Mark next-day availability for **Breakfast, Lunch, Evening Snacks, Dinner**
- Students on approved leave pre-marked and locked; "all available" quick action
- Round progress; headcount **locks at cut-off time** (admin-only edits after, with a required reason kept in the Activity log)
- Absent-in-room (without leave) alert
- Next-day headcount summary (per meal, veg / non-veg) sent to the canteen dashboard

### 7. Meal Serving & QR Verification
- Dynamic student QR in the PWA (refreshes every 10 s, valid for the current meal only)
- Counter scanner screen (continuous camera scan)
- Shows student photo, name and room on success; clear reason on failure
- One serve per student per meal; unplanned diners recorded separately with a reason (forgot to book, back from leave early, guest, other)
- Warning banner and result note when a meal is scanned outside its serving time (30 minutes' grace either side)
- Manual fallback by roll number (flagged)
- Live counts: expected / served / remaining; multiple counters
- On session close: booked-but-not-served students are marked **Missed** and the parent is alerted

### 8. Inventory (Canteen)
- Item master (vegetables, fish, meat, rice, oil, dairy, groceries…) with units and minimum level
- Low-stock alert to canteen and office (once a day per item)
- Physical stock count (Inventory → Stock count): counted vs system, differences corrected in one save
- Supplier master
- Purchase entry (e.g. "10 kg vegetables today") with rate and amount
- **Bill upload** (photo / PDF); "no bill" requires a reason and is flagged
- Admin verification of purchases
- Stock issue to kitchen, adjustments (spoilage / damage), physical stock count
- **Available stock dashboard**, low-stock alerts, perishable tracking
- Purchase register, consumption and spend reports

### 9. Food Production & Waste
- Weekly menu planning
- Per meal and dish: quantity prepared (kg) and **quantity wasted (kg)**, with a reason
- Waste totals per item / meal / day, and waste as a share of what was prepared
- Optional plate waste; waste reasons
- Waste dashboard (daily / weekly / monthly in kg, trends), per-head analysis, headcount accuracy

### 10. Student App (PWA)
- Installable from a link (no app store), offline shell, push notifications
- Today's menu and meal status, **My Meal QR**
- Meal history, optional pre-marking of next-day meals
- Leave requests (submit / track / extend / cancel)
- Room details, roommates, warden contact, notices
- Complaints with photos, a progress tracker and Fixed / Not fixed confirmation

### 11. Parent App (PWA)
- Installable phone app built like the student app: tab bar with Home, Leave, Meals, Alerts and Profile
- Login with email + password or email OTP
- Child's status (in hostel / on leave / checked out), leave requests and approvals
- Check-out / check-in times, meal attendance, alert history
- Switch between multiple children; contact the hostel
- Choose WhatsApp, email or both for alerts (safety alerts always both)
- Ask the office: questions answered on Admin → Students → Parent questions, reply arrives as an alert

### 12. Notifications
- Email: always automatic
- WhatsApp modes (set in Settings): **Off / Click-to-chat / API**
- Click-to-chat: "WhatsApp to send" list for Admin / Warden / Hostel Staff with one-tap Send (pre-filled `wa.me` link), marked Sent with user and time
- Push and in-app notifications
- Editable templates, trigger rules, instant or daily digest, queue with retry, notification log, quiet hours

### 13. Dashboards & Reports
- Admin, Warden and Canteen dashboards
- Occupancy, leave & movement, meals (headcount vs served vs missed), inventory, purchases, waste
- Export to Excel / PDF, print-friendly

### 14. Settings
- College name, office address, phone and email (shown in email footers and on the parent app's Ask the office screen); the C.A.T logo is built in
- Meal names and serving times; headcount cut-off time
- Leave rules: late-return grace, longest leave, minimum notice, parent confirmation before approval (approvers are set in Roles & permissions)
- Notification settings (WhatsApp mode, credentials, SMTP, templates, quiet hours)
- QR settings (refresh interval, clock tolerance, manual fallback)
- Masters (categories, units, courses, reasons); academic year

### 15. Audit & Security
- Audit log of all create / update / delete actions (old and new values)
- Login history (Sign-ins tab on the Activity log)
- Daily backup of the MySQL database and `storage/uploads/`
- Role-restricted data access; soft delete only

---

## QR Meal Verification Design

A fixed QR built from mobile + email can be screenshotted and shared, and cannot be revoked. Instead, the app uses a **dynamic signed QR shown by the student and scanned by the counter**. The code is **shown only while the student presses and holds the button under it** (the finger never covers the code, so the counter can scan it), and hides when they let go, switch apps or leave the window; a website cannot block screenshots outright, so this makes them hard to take and the 10-second slot makes any screenshot expire quickly.

```
Registration:  secret = HMAC-SHA256(MASTER_KEY, mobile + email + student_id + salt)
                  └─ stored encrypted on the server, delivered once to the bound student device

Student PWA:   payload = student_id | meal_code | time_slot(10s) | sig
               sig     = HMAC(secret, student_id | meal_code | time_slot)   → QR redraws every 10 s

Counter:       scan → recompute sig → time_slot within ±2 → meal session open
               → student active & marked available (first serving)
               → show photo / name / room → record serve (device, staff, time, method)
```

- Screenshots expire within about 30 s (10-second slots, ±2 slots for phone clocks); meals have no limit (repeat servings are recorded and numbered; a scan within a minute of the last serving is ignored as a double read)
- Mobile number and email are never readable from the QR
- Lost phone: admin regenerates the salt, and old QR codes stop working immediately
- Scanner tolerates short network drops and syncs serves afterwards
- Fallback: manual search by roll number with photo check (flagged in reports)

**Missed meal:** when the serving window closes, students marked available but not served are recorded as `missed`, and a parent alert is sent (immediately or as a daily digest).

---

## Notifications

| Event | Student | Parent | Admin / Warden | Canteen |
|---|---|---|---|---|
| Leave submitted | In-app | WhatsApp + Email + Portal | In-app + Email | – |
| Leave approved / rejected | Push | WhatsApp + Email + Portal | – | – |
| Checked out / checked in | – | WhatsApp + Email | In-app | – |
| Overdue return | Push | WhatsApp + Email | In-app + Email | – |
| Absent in room (no leave) | – | WhatsApp + Email (configurable) | In-app + Email | – |
| Meal missed | Push | WhatsApp + Email | Daily report | – |
| Headcount not done by cut-off | – | – | In-app + Email | – |
| Headcount finalised | – | – | – | In-app |
| Low stock | – | – | In-app | In-app |
| Purchase without bill | – | – | In-app (Admin) | – |

WhatsApp is sent automatically in **API** mode; in **Click-to-chat** mode it appears in the "WhatsApp to send" list.

---

## Key Business Rules

1. A room holds at most 3 active students; capacity can be lower, never higher.
2. A student has only one active room allocation at a time.
3. Vacated students cannot log in or be marked for meals; their bed is released from the exit date.
4. Leave requires admin approval; approved leave auto-excludes meals for the leave period.
5. Check-out / check-in are stored with date-time and the staff member who marked them.
6. Next-day headcount locks at the cut-off time; later edits are admin-only and audit-logged.
7. Meals have no limit: a student can be served the same meal again and every serving is recorded; a QR code is valid only for the current session and 10-second slot.
8. Booked but not served by session close means `missed`, and the parent is alerted.
9. Stock cannot go negative; issues larger than the available stock are blocked.
10. Waste is entered in kg per item per meal and can't be more than the quantity prepared.
11. Purchases without a bill need a reason and are flagged for admin review.
12. Records are soft-deleted; all key edits are audit-logged.

---

## Database Tables

| Table(s) | Purpose |
|---|---|
| `users` | Login accounts for all roles |
| `students`, `parents`, `student_parents` | Student profiles, parent details, links |
| `blocks`, `floors`, `rooms`, `beds` | Hostel structure |
| `room_allocations` | Allocation history with start / end dates |
| `leave_requests`, `movements` | Leave workflow and check-out / check-in events |
| `night_rounds`, `room_presence`, `meal_availability` | Warden round and next-day headcount |
| `meal_sessions`, `meal_servings` | Meal windows and serve records |
| `inventory_items`, `item_categories`, `units`, `suppliers` | Inventory masters |
| `purchases`, `purchase_items`, `purchase_bills`, `stock_transactions` | Purchases, bills, stock ledger |
| `menus`, `food_production`, `food_waste` | Menu, quantities, waste |
| `notifications`, `notification_templates` | Message log and templates |
| `complaints`, `complaint_files`, `complaint_events`, `technicians` | Complaint tickets, their photos (reported and finished work), timeline, and technicians |
| `asset_types`, `places`, `assets`, `asset_moves` | Kinds of asset with number prefixes, non-room places, numbered assets and their move / status history |
| `roles`, `role_permissions` | Built-in and custom roles and their View / Add / Edit / Delete permissions per screen (`users.role_id` links an account to a custom role) |
| `settings`, `audit_logs`, `login_history`, `schema_migrations` | Configuration, audit, migrations |

---

## Project Structure

```
hostel_management/
├── app/
│   ├── login/                   # portal chooser, login/[portal] themed sign-in pages, auth server actions
│   ├── account/                 # change password (all roles)
│   ├── admin/                   # Admin portal: dashboard, students, rooms, hostel, users
│   ├── warden/ canteen/ staff/ asset/ parent/ student/   # portals
│   ├── globals.css              # design tokens (Tailwind v4 @theme)
│   └── layout.tsx               # fonts: Plus Jakarta Sans + Fraunces
├── components/
│   ├── ui/                      # Button, Card, Badge, Field/Input, Dialog, Table, StatCard…
│   └── shell/                   # sidebar, top bar, role portals
├── lib/
│   ├── db.ts                    # mysql2 pool, query / execute / transaction helpers
│   ├── session.ts, auth.ts      # signed-cookie sessions (jose), role guards
│   ├── hostel.ts                # allocation rules: allocate, transfer, release, vacate
│   ├── audit.ts, settings.ts, utils.ts
├── middleware.ts                # protects portal routes by role
├── db/
│   ├── migrations/              # 001_core_schema.sql …
│   ├── migrate.mjs              # migration runner (schema_migrations table)
│   └── seed.mjs                 # admin + optional demo data
├── docs/                        # Word documents
└── storage/uploads/             # private uploads (bills, photos), not in /public
```

> Phase 1 uses its own signed-cookie sessions (jose + bcrypt) instead of Auth.js: simpler with plain SQL, and no extra dependency.
> Local development runs on XAMPP's MariaDB 10.4; the schema also works on MySQL 8.

---

## Configuration

**Environment variables (`.env.local`):**

```ini
DATABASE_HOST=localhost
DATABASE_PORT=3306
DATABASE_USER=root
DATABASE_PASSWORD=
DATABASE_NAME=hostel_management

AUTH_SECRET=change-me
QR_MASTER_KEY=change-me

SEED_ADMIN_EMAIL=admin@hostel.local
SEED_ADMIN_PASSWORD=

SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
MAIL_FROM="Hostel <no-reply@example.com>"

# WhatsApp: off | click_to_chat | api
WHATSAPP_MODE=click_to_chat
WHATSAPP_API_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=

VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=

UPLOAD_DIR=./storage/uploads
```

> The camera scanner and PWA install need HTTPS. On localhost this works; on a LAN or production server, use HTTPS.

---

## Hosting on Vercel

The app runs on Vercel with a few differences from a normal server, all handled in the code:

| Topic | On Vercel |
|---|---|
| Database | A MySQL-compatible database reachable from the internet, e.g. **TiDB Cloud** from the Vercel Marketplace (its `TIDB_*` variables are read automatically, with TLS), or `DATABASE_URL` |
| Uploads | Connect a **Vercel Blob** store to the project; its `BLOB_READ_WRITE_TOKEN` switches uploads from `storage/uploads` to Blob. Photos are shrunk in the browser first (Vercel limits a request to 4.5 MB) |
| Time zone | Servers run on UTC; the app and every database session use `APP_TIMEZONE` (default `Asia/Kolkata`) and `DB_TIME_ZONE` (default `+05:30`) |
| Background checks | No always-running server: the checks run after page requests (at most once a minute) and from Vercel Cron (`vercel.json`, daily on the Hobby plan) via `/api/cron` |
| Backups | The nightly `mysqldump` backup is off on Vercel; use the database provider's backups |
| Build | `npm run vercel-build` (used by Vercel automatically) applies the migrations, creates the admin account and, with `DEMO_DATA=1`, loads the demo data once, then builds |

### Without a database server (demo snapshot)

Set `DATA_SNAPSHOT=1` and the app runs on **`db/snapshot/`**, a SQLite copy of the database with its photos and bills that ships with the code, so no MySQL server is needed (this is how the Vercel demo runs).

- **Make or refresh the snapshot** from your local MySQL: `npm run db:snapshot`, then commit `db/snapshot/`. Password hashes, phone bindings and the sign-in log are not copied.
- **Passwords:** admins sign in with `SEED_ADMIN_PASSWORD`, every other account (students, parents, staff) with `SEED_DEMO_PASSWORD`; set both in Vercel.
- **Changes are temporary:** each Vercel server works on its own copy in its temp folder, so anything saved on the site is lost when that server is recycled and may not be visible to other visitors. Use a real MySQL database (above) to keep data.
- **Try it locally:** `npm run dev:snapshot` (http://localhost:3002, no MySQL needed).
- `lib/snapshot-db.ts` translates the app's MySQL statements to SQLite (`IF`, `NOW()`, `INTERVAL`, `GROUP_CONCAT … SEPARATOR`, `ON DUPLICATE KEY UPDATE`, `FIELD`, `DATE_FORMAT` and so on) and returns mysql2-shaped results, so the rest of the app is unchanged.

**Environment variables to set in Vercel** (Project → Settings → Environment Variables): `AUTH_SECRET`, `QR_MASTER_KEY`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, optionally `DEMO_DATA=1` with `SEED_DEMO_PASSWORD`, `RECAPTCHA_SITE_KEY` / `RECAPTCHA_SECRET_KEY` for the sign-in captcha (keys from google.com/recaptcha/admin, type Challenge v2 checkbox, with the site's domain added), `APP_URL` (the site address), and SMTP settings for email. The database and Blob variables are added by their integrations.

---

## Running in Production

```bash
npm ci
npm run db:migrate
npm run db:seed            # first admin only, no demo data
npm run build
npm start                  # or: pm2 start npm --name hostel -- start
```

- Put it behind **HTTPS** (e.g. Nginx or IIS with a certificate). The camera scanner and installing the student app need it.
- Use a dedicated MySQL user (not `root`) with a strong password, and long random `AUTH_SECRET` and `QR_MASTER_KEY` values. **Never change `QR_MASTER_KEY` after go-live**: every student's meal QR would stop working until their phone is reset.
- Set `APP_URL` to the public address, and fill in the SMTP settings.
- Run one app instance with background jobs; set `HMS_DISABLE_JOBS=1` on any extra instance.
- Security headers (no framing, no MIME sniffing, camera only for this site) are set in `next.config.ts`.

---

## Implementation Phases

| Phase | Scope |
|---|---|
| 1. Foundation ✅ | Auth & users, hostel setup, students, room allocation, settings |
| 2. Food operations ✅ | Warden headcount, student PWA, dynamic QR & scanner, meal reports |
| 3. Canteen ✅ | Inventory, bill upload, stock dashboard, production & waste |
| 4. Leave & parents ✅ | Leave workflow, check-out / check-in, parent app, email + WhatsApp click-to-chat |
| 5. Insights & hardening ✅ | Reports with Excel / PDF, student Excel import, activity log, automatic backups, security headers |

---

## Open Points

- College name, logo, number of blocks, rooms and students
- Meal timings and night-round cut-off time
- Missed-meal alerts: per meal or daily digest
- Leave approver(s) and whether parent acknowledgement is required
- Whether students may pre-mark next-day meals
- When (if ever) to enable the automatic WhatsApp API
- Hosting: on-premise server or VPS
