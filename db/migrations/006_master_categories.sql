-- Master categories: the built-in lists plus any new lists the admin creates.
-- Custom lists can be shown on the student form as an extra drop-down.

CREATE TABLE master_categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(30) NOT NULL,
  title VARCHAR(60) NOT NULL,
  singular VARCHAR(40) NOT NULL,
  description VARCHAR(255) NULL,
  group_name VARCHAR(40) NOT NULL DEFAULT 'Other',
  is_system TINYINT(1) NOT NULL DEFAULT 0,
  show_on_student TINYINT(1) NOT NULL DEFAULT 0,
  is_required TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_mcat_code (code),
  UNIQUE KEY uq_mcat_title (title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO master_categories (code, title, singular, description, group_name, is_system, sort_order) VALUES
  ('course', 'Courses', 'course', 'Course choices on the student form and Excel import.', 'Students', 1, 1),
  ('department', 'Departments', 'department', 'Department choices on the student form and Excel import.', 'Students', 1, 2),
  ('item_category', 'Item categories', 'category', 'Groups for canteen items, e.g. Vegetables, Fish. Used for filters and spend by category.', 'Canteen', 1, 3),
  ('unit', 'Units', 'unit', 'Units for canteen items and purchases, e.g. kg, litre, packet.', 'Canteen', 1, 4),
  ('waste_reason', 'Waste reasons', 'reason', 'Reasons the canteen picks when cooked food is wasted.', 'Canteen', 1, 5),
  ('leave_type', 'Leave types', 'leave type', 'Types students choose when requesting leave.', 'Leave & exits', 1, 6),
  ('exit_reason', 'Leaving reasons', 'reason', 'Reasons shown when a student permanently leaves the hostel.', 'Leave & exits', 1, 7);

-- Every list value belongs to a known category
ALTER TABLE master_values
  ADD CONSTRAINT fk_master_values_category FOREIGN KEY (type) REFERENCES master_categories(code) ON UPDATE CASCADE ON DELETE CASCADE;

-- Values chosen for custom lists shown on the student form
CREATE TABLE student_master_values (
  student_id INT UNSIGNED NOT NULL,
  category_code VARCHAR(30) NOT NULL,
  value_id INT UNSIGNED NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, category_code),
  KEY ix_smv_value (value_id),
  CONSTRAINT fk_smv_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_smv_category FOREIGN KEY (category_code) REFERENCES master_categories(code) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_smv_value FOREIGN KEY (value_id) REFERENCES master_values(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
