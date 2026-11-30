-- Masters: editable lists used across the app (courses, departments, units, leave types,
-- waste reasons, exit reasons). Item categories keep their own table, now with an on/off flag.

CREATE TABLE master_values (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type VARCHAR(30) NOT NULL,
  code VARCHAR(40) NOT NULL,
  label VARCHAR(80) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_master_code (type, code),
  UNIQUE KEY uq_master_label (type, label),
  KEY ix_master_type (type, is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO master_values (type, code, label, sort_order) VALUES
  ('unit', 'kg', 'kg', 1), ('unit', 'litre', 'litre', 2), ('unit', 'nos', 'nos', 3),
  ('unit', 'packet', 'packet', 4), ('unit', 'dozen', 'dozen', 5), ('unit', 'cylinder', 'cylinder', 6),
  ('leave_type', 'home', 'Going home', 1), ('leave_type', 'outing', 'Day outing', 2),
  ('leave_type', 'medical', 'Medical', 3), ('leave_type', 'other', 'Other', 4),
  ('waste_reason', 'over_production', 'Cooked too much', 1), ('waste_reason', 'students_absent', 'Students absent', 2),
  ('waste_reason', 'quality_issue', 'Quality issue', 3), ('waste_reason', 'spoiled', 'Spoiled', 4), ('waste_reason', 'other', 'Other', 5),
  ('exit_reason', 'course_completed', 'Course completed', 1), ('exit_reason', 'discontinued', 'Discontinued studies', 2),
  ('exit_reason', 'day_scholar', 'Moved to day scholar', 3), ('exit_reason', 'transferred', 'Transferred to another hostel', 4),
  ('exit_reason', 'disciplinary', 'Disciplinary action', 5), ('exit_reason', 'other', 'Other', 6);

-- Courses and departments already used by students become the starting lists
INSERT IGNORE INTO master_values (type, code, label, sort_order)
  SELECT 'course', LEFT(LOWER(REPLACE(REPLACE(TRIM(course), '.', ''), ' ', '_')), 40), TRIM(course), 0
    FROM students WHERE course IS NOT NULL AND TRIM(course) <> '' GROUP BY TRIM(course);
INSERT IGNORE INTO master_values (type, code, label, sort_order)
  SELECT 'department', LEFT(LOWER(REPLACE(REPLACE(TRIM(department), '.', ''), ' ', '_')), 40), TRIM(department), 0
    FROM students WHERE department IS NOT NULL AND TRIM(department) <> '' GROUP BY TRIM(department);

-- Values that used to be fixed in the database now come from the masters
ALTER TABLE inventory_items MODIFY unit VARCHAR(20) NOT NULL DEFAULT 'kg';
ALTER TABLE leave_requests MODIFY leave_type VARCHAR(30) NOT NULL DEFAULT 'home';
ALTER TABLE food_production MODIFY waste_reason VARCHAR(30) NULL;

ALTER TABLE item_categories ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1;
