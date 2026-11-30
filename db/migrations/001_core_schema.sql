-- Core schema: users, settings, hostel structure, students, parents, allocations, audit

CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NULL,
  mobile VARCHAR(20) NULL,
  password_hash VARCHAR(100) NOT NULL,
  role ENUM('admin','warden','canteen','student','parent') NOT NULL,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  must_change_password TINYINT(1) NOT NULL DEFAULT 0,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_mobile (mobile),
  KEY ix_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE settings (
  `key` VARCHAR(80) PRIMARY KEY,
  `value` TEXT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE blocks (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  code VARCHAR(10) NOT NULL,
  gender ENUM('boys','girls','mixed') NOT NULL DEFAULT 'boys',
  description VARCHAR(255) NULL,
  warden_user_id INT UNSIGNED NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_blocks_code (code),
  CONSTRAINT fk_blocks_warden FOREIGN KEY (warden_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE floors (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  block_id INT UNSIGNED NOT NULL,
  level TINYINT NOT NULL,
  name VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_floors_block_level (block_id, level),
  CONSTRAINT fk_floors_block FOREIGN KEY (block_id) REFERENCES blocks(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE rooms (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  block_id INT UNSIGNED NOT NULL,
  floor_id INT UNSIGNED NOT NULL,
  room_number VARCHAR(20) NOT NULL,
  room_type ENUM('non_ac','ac') NOT NULL DEFAULT 'non_ac',
  capacity TINYINT UNSIGNED NOT NULL DEFAULT 3,
  status ENUM('active','maintenance','blocked') NOT NULL DEFAULT 'active',
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_rooms_block_number (block_id, room_number),
  CONSTRAINT ck_rooms_capacity CHECK (capacity BETWEEN 1 AND 3),
  CONSTRAINT fk_rooms_block FOREIGN KEY (block_id) REFERENCES blocks(id) ON DELETE CASCADE,
  CONSTRAINT fk_rooms_floor FOREIGN KEY (floor_id) REFERENCES floors(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE beds (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  room_id INT UNSIGNED NOT NULL,
  bed_no TINYINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_beds_room_no (room_id, bed_no),
  CONSTRAINT ck_beds_no CHECK (bed_no BETWEEN 1 AND 3),
  CONSTRAINT fk_beds_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE students (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  reg_no VARCHAR(30) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  gender ENUM('male','female','other') NOT NULL,
  dob DATE NULL,
  course VARCHAR(80) NULL,
  department VARCHAR(80) NULL,
  year_of_study TINYINT UNSIGNED NULL,
  mobile VARCHAR(20) NOT NULL,
  email VARCHAR(160) NOT NULL,
  address TEXT NULL,
  blood_group VARCHAR(5) NULL,
  photo_path VARCHAR(255) NULL,
  food_preference ENUM('veg','non_veg') NOT NULL DEFAULT 'non_veg',
  allergies VARCHAR(255) NULL,
  joined_on DATE NOT NULL,
  status ENUM('active','on_leave','vacated','suspended') NOT NULL DEFAULT 'active',
  left_on DATE NULL,
  exit_reason VARCHAR(255) NULL,
  qr_salt VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_students_user (user_id),
  UNIQUE KEY uq_students_reg (reg_no),
  UNIQUE KEY uq_students_mobile (mobile),
  UNIQUE KEY uq_students_email (email),
  KEY ix_students_status (status),
  CONSTRAINT fk_students_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE parents (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  name VARCHAR(120) NOT NULL,
  relation ENUM('father','mother','guardian') NOT NULL DEFAULT 'father',
  mobile VARCHAR(20) NOT NULL,
  whatsapp VARCHAR(20) NULL,
  email VARCHAR(160) NULL,
  address TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_parents_mobile (mobile),
  UNIQUE KEY uq_parents_user (user_id),
  CONSTRAINT fk_parents_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE student_parents (
  student_id INT UNSIGNED NOT NULL,
  parent_id INT UNSIGNED NOT NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (student_id, parent_id),
  CONSTRAINT fk_sp_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_sp_parent FOREIGN KEY (parent_id) REFERENCES parents(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One active allocation per student and per bed, enforced with stored generated columns
CREATE TABLE room_allocations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id INT UNSIGNED NOT NULL,
  room_id INT UNSIGNED NOT NULL,
  bed_id INT UNSIGNED NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NULL,
  end_reason VARCHAR(255) NULL,
  allocated_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  active_student_id INT UNSIGNED AS (IF(end_date IS NULL, student_id, NULL)) STORED,
  active_bed_id INT UNSIGNED AS (IF(end_date IS NULL, bed_id, NULL)) STORED,
  UNIQUE KEY uq_alloc_active_student (active_student_id),
  UNIQUE KEY uq_alloc_active_bed (active_bed_id),
  KEY ix_alloc_room (room_id),
  CONSTRAINT fk_alloc_student FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_alloc_room FOREIGN KEY (room_id) REFERENCES rooms(id),
  CONSTRAINT fk_alloc_bed FOREIGN KEY (bed_id) REFERENCES beds(id),
  CONSTRAINT fk_alloc_by FOREIGN KEY (allocated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  action VARCHAR(60) NOT NULL,
  entity VARCHAR(60) NOT NULL,
  entity_id VARCHAR(40) NULL,
  details TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_audit_entity (entity, entity_id),
  KEY ix_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE login_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  identifier VARCHAR(160) NOT NULL,
  success TINYINT(1) NOT NULL,
  ip VARCHAR(64) NULL,
  user_agent VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_login_identifier (identifier, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO settings (`key`, `value`) VALUES
  ('college_name', 'College Hostel'),
  ('hostel_tagline', 'Hostel Management System'),
  ('headcount_cutoff', '22:30'),
  ('whatsapp_mode', 'click_to_chat');
