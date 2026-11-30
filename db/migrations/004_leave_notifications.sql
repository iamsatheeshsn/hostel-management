-- Phase 4: leave requests, check-out / check-in movements, notifications (email, WhatsApp, in-app)

CREATE TABLE leave_requests (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  leave_type ENUM('home','outing','medical','other') NOT NULL DEFAULT 'home',
  from_at DATETIME NOT NULL,
  to_at DATETIME NOT NULL,
  reason VARCHAR(255) NOT NULL,
  destination VARCHAR(120) NULL,
  contact_phone VARCHAR(20) NULL,
  status ENUM('pending','approved','rejected','cancelled','completed') NOT NULL DEFAULT 'pending',
  parent_ack_at DATETIME NULL,
  decided_by INT UNSIGNED NULL,
  decided_at DATETIME NULL,
  decision_note VARCHAR(255) NULL,
  ext_to_at DATETIME NULL,
  ext_reason VARCHAR(255) NULL,
  ext_status ENUM('pending','approved','rejected') NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_leave_student (student_id, status),
  KEY ix_leave_dates (status, from_at, to_at),
  CONSTRAINT ck_leave_dates CHECK (to_at > from_at),
  CONSTRAINT fk_leave_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_leave_decided FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE movements (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  leave_id INT UNSIGNED NULL,
  direction ENUM('out','in') NOT NULL,
  moved_at DATETIME NOT NULL,
  note VARCHAR(255) NULL,
  marked_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_move_student (student_id, moved_at),
  CONSTRAINT fk_move_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_move_leave FOREIGN KEY (leave_id) REFERENCES leave_requests(id) ON DELETE SET NULL,
  CONSTRAINT fk_move_by FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Is the student physically outside the hostel right now? Set on check-out, cleared on check-in.
ALTER TABLE students ADD COLUMN out_since DATETIME NULL AFTER status;

CREATE TABLE notifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  event VARCHAR(40) NOT NULL,
  student_id INT UNSIGNED NULL,
  recipient_type ENUM('parent','student','admin','warden','canteen') NOT NULL,
  recipient_user_id INT UNSIGNED NULL,
  channel ENUM('email','whatsapp','inapp') NOT NULL,
  to_address VARCHAR(160) NULL,
  subject VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  link VARCHAR(255) NULL,
  status ENUM('queued','sent','failed','manual','skipped') NOT NULL,
  error VARCHAR(255) NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  sent_at DATETIME NULL,
  sent_by INT UNSIGNED NULL,
  read_at DATETIME NULL,
  dedupe_key VARCHAR(120) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_notif_dedupe (dedupe_key),
  KEY ix_notif_status (channel, status),
  KEY ix_notif_user (recipient_user_id, channel, read_at),
  KEY ix_notif_student (student_id, created_at),
  CONSTRAINT fk_notif_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_user FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_sent_by FOREIGN KEY (sent_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Remembers which background checks already ran (e.g. missed-meal check for a meal on a date)
CREATE TABLE job_runs (
  job_key VARCHAR(120) PRIMARY KEY,
  ran_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO settings (`key`, `value`) VALUES
  ('notify_leave', '1'),
  ('notify_movement', '1'),
  ('notify_missed_meal', 'instant'),
  ('notify_absent_parent', '0'),
  ('notify_overdue', '1'),
  ('leave_grace_minutes', '60'),
  ('whatsapp_template', 'hostel_alert')
ON DUPLICATE KEY UPDATE `value` = `value`;
