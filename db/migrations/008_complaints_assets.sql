-- Complaints (ticketing), technicians, asset management, and the Asset Manager role.

-- New role: Asset Manager (own portal at /asset)
ALTER TABLE users MODIFY role ENUM('admin','warden','canteen','staff','asset','student','parent') NOT NULL;
ALTER TABLE notifications MODIFY recipient_type ENUM('parent','student','admin','warden','canteen','staff','asset') NOT NULL;

-- Choice lists for complaint categories and asset categories (editable in Masters)
INSERT INTO master_categories (code, title, singular, description, group_name, is_system, sort_order) VALUES
  ('complaint_category', 'Complaint categories', 'category', 'Kinds of problems students can report, e.g. Electrical, Plumbing. Technicians are matched by category.', 'Complaints & assets', 1, 8),
  ('asset_category', 'Asset categories', 'category', 'Groups for assets, e.g. Furniture, Kitchenware. Used for filters and counts.', 'Complaints & assets', 1, 9);

INSERT INTO master_values (type, code, label, sort_order) VALUES
  ('complaint_category', 'electrical', 'Electrical', 1),
  ('complaint_category', 'plumbing', 'Plumbing', 2),
  ('complaint_category', 'furniture', 'Furniture', 3),
  ('complaint_category', 'cleaning', 'Cleaning', 4),
  ('complaint_category', 'internet', 'Internet / Wi-Fi', 5),
  ('complaint_category', 'other', 'Other', 6),
  ('asset_category', 'furniture', 'Furniture', 1),
  ('asset_category', 'kitchenware', 'Kitchenware', 2),
  ('asset_category', 'electrical', 'Electrical', 3),
  ('asset_category', 'bedding', 'Bedding', 4),
  ('asset_category', 'appliances', 'Appliances', 5);

-- ---------- Assets ----------
CREATE TABLE asset_types (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  category VARCHAR(40) NOT NULL,
  prefix VARCHAR(6) NOT NULL,
  next_no INT UNSIGNED NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_asset_type_name (name),
  UNIQUE KEY uq_asset_type_prefix (prefix)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Places that are not student rooms: kitchen, dining hall, store, office…
CREATE TABLE places (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  code VARCHAR(20) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_place_name (name),
  UNIQUE KEY uq_place_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO places (name, code, sort_order) VALUES
  ('Kitchen', 'KIT', 1), ('Dining hall', 'DIN', 2), ('Store room', 'STR', 3), ('Office', 'OFF', 4);

CREATE TABLE assets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  asset_no VARCHAR(20) NOT NULL,
  asset_type_id INT UNSIGNED NOT NULL,
  room_id INT UNSIGNED NULL,
  place_id INT UNSIGNED NULL,
  status ENUM('in_use','in_store','repair','damaged','disposed') NOT NULL DEFAULT 'in_use',
  purchase_date DATE NULL,
  cost DECIMAL(10,2) NULL,
  supplier VARCHAR(120) NULL,
  warranty_until DATE NULL,
  notes VARCHAR(255) NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_asset_no (asset_no),
  KEY ix_asset_room (room_id),
  KEY ix_asset_place (place_id),
  KEY ix_asset_type (asset_type_id, status),
  -- An asset is in a room OR a place (or neither = store). The app enforces this (lib/assets.ts):
  -- MySQL 8 and newer MariaDB don't allow a CHECK on columns with ON DELETE SET NULL foreign keys.
  CONSTRAINT fk_asset_type FOREIGN KEY (asset_type_id) REFERENCES asset_types(id),
  CONSTRAINT fk_asset_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL,
  CONSTRAINT fk_asset_place FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE SET NULL,
  CONSTRAINT fk_asset_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every move or status change of an asset
CREATE TABLE asset_moves (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  asset_id INT UNSIGNED NOT NULL,
  action ENUM('added','moved','status') NOT NULL,
  from_room_id INT UNSIGNED NULL,
  from_place_id INT UNSIGNED NULL,
  to_room_id INT UNSIGNED NULL,
  to_place_id INT UNSIGNED NULL,
  from_status VARCHAR(20) NULL,
  to_status VARCHAR(20) NULL,
  note VARCHAR(255) NULL,
  moved_by INT UNSIGNED NULL,
  moved_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_asset_moves (asset_id, moved_at),
  CONSTRAINT fk_amove_asset FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE,
  CONSTRAINT fk_amove_by FOREIGN KEY (moved_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------- Complaints ----------
CREATE TABLE technicians (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  trade VARCHAR(40) NOT NULL,
  email VARCHAR(160) NOT NULL,
  phone VARCHAR(20) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_tech_trade (trade, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE complaints (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ticket_no VARCHAR(20) NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  room_id INT UNSIGNED NULL,
  location_note VARCHAR(120) NULL,
  category VARCHAR(40) NOT NULL,
  title VARCHAR(120) NOT NULL,
  description TEXT NULL,
  priority ENUM('normal','urgent') NOT NULL DEFAULT 'normal',
  asset_id INT UNSIGNED NULL,
  status ENUM('submitted','in_review','assigned','in_progress','resolved','closed','rejected','cancelled') NOT NULL DEFAULT 'submitted',
  technician_id INT UNSIGNED NULL,
  assigned_at DATETIME NULL,
  resolution_note VARCHAR(500) NULL,
  resolved_at DATETIME NULL,
  resolved_by INT UNSIGNED NULL,
  closed_at DATETIME NULL,
  reopen_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ticket_no (ticket_no),
  KEY ix_complaint_status (status, created_at),
  KEY ix_complaint_student (student_id, created_at),
  KEY ix_complaint_room (room_id),
  CONSTRAINT fk_complaint_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_complaint_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL,
  CONSTRAINT fk_complaint_asset FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE SET NULL,
  CONSTRAINT fk_complaint_tech FOREIGN KEY (technician_id) REFERENCES technicians(id) ON DELETE SET NULL,
  CONSTRAINT fk_complaint_resolved_by FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE complaint_files (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT UNSIGNED NOT NULL,
  kind ENUM('report','completion') NOT NULL DEFAULT 'report',
  file_path VARCHAR(255) NOT NULL,
  mime VARCHAR(60) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  original_name VARCHAR(200) NOT NULL,
  uploaded_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_cfile_complaint (complaint_id, kind),
  CONSTRAINT fk_cfile_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
  CONSTRAINT fk_cfile_by FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Timeline of every step of a complaint
CREATE TABLE complaint_events (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT UNSIGNED NOT NULL,
  status VARCHAR(20) NOT NULL,
  note VARCHAR(500) NULL,
  technician_id INT UNSIGNED NULL,
  email_status ENUM('sent','not_set_up','failed') NULL,
  by_user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_cevent_complaint (complaint_id, created_at),
  CONSTRAINT fk_cevent_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
  CONSTRAINT fk_cevent_tech FOREIGN KEY (technician_id) REFERENCES technicians(id) ON DELETE SET NULL,
  CONSTRAINT fk_cevent_by FOREIGN KEY (by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A resolved complaint closes on its own after this many days if the student does nothing
INSERT INTO settings (`key`, `value`) VALUES ('complaint_autoclose_days', '3')
  ON DUPLICATE KEY UPDATE `value` = `value`;
