-- Phase 2: meal timings, night round presence, meal availability (headcount), meal serving, student device binding

CREATE TABLE meal_types (
  code VARCHAR(20) PRIMARY KEY,
  name VARCHAR(40) NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  sort_order TINYINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO meal_types (code, name, start_time, end_time, sort_order) VALUES
  ('breakfast', 'Breakfast', '07:00', '09:30', 1),
  ('lunch', 'Lunch', '12:30', '14:30', 2),
  ('snacks', 'Evening Snacks', '16:30', '17:45', 3),
  ('dinner', 'Dinner', '19:30', '21:30', 4);

ALTER TABLE students
  ADD COLUMN device_id VARCHAR(64) NULL AFTER qr_salt,
  ADD COLUMN device_bound_at DATETIME NULL AFTER device_id;

-- Warden's night round: is the student in the room tonight?
CREATE TABLE room_presence (
  student_id INT UNSIGNED NOT NULL,
  round_date DATE NOT NULL,
  room_id INT UNSIGNED NULL,
  status ENUM('present','absent') NOT NULL,
  marked_by INT UNSIGNED NULL,
  marked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, round_date),
  KEY ix_presence_date (round_date, status),
  CONSTRAINT fk_presence_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_presence_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL,
  CONSTRAINT fk_presence_by FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Headcount: will the student eat this meal on this date?
CREATE TABLE meal_availability (
  student_id INT UNSIGNED NOT NULL,
  meal_date DATE NOT NULL,
  meal_code VARCHAR(20) NOT NULL,
  available TINYINT(1) NOT NULL,
  source ENUM('warden','student','admin','system') NOT NULL,
  marked_by INT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, meal_date, meal_code),
  KEY ix_avail_date (meal_date, meal_code, available),
  CONSTRAINT fk_avail_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_avail_meal FOREIGN KEY (meal_code) REFERENCES meal_types(code),
  CONSTRAINT fk_avail_by FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One serve per student per meal per day
CREATE TABLE meal_servings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  meal_date DATE NOT NULL,
  meal_code VARCHAR(20) NOT NULL,
  served_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  served_by INT UNSIGNED NULL,
  method ENUM('qr','manual') NOT NULL,
  planned TINYINT(1) NOT NULL,
  note VARCHAR(255) NULL,
  UNIQUE KEY uq_serving (student_id, meal_date, meal_code),
  KEY ix_serving_date (meal_date, meal_code),
  CONSTRAINT fk_serving_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_serving_meal FOREIGN KEY (meal_code) REFERENCES meal_types(code),
  CONSTRAINT fk_serving_by FOREIGN KEY (served_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO settings (`key`, `value`) VALUES
  ('student_premark', '1'),
  ('qr_slot_seconds', '30'),
  ('qr_skew_slots', '1')
ON DUPLICATE KEY UPDATE `value` = `value`;
