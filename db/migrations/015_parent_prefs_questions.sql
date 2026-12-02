-- PP-09: how each parent wants optional alerts (the in-app alert is always kept; safety alerts always use both)
ALTER TABLE parents ADD COLUMN alert_channels ENUM('both','whatsapp','email') NOT NULL DEFAULT 'both' AFTER email;

-- PP-08: questions parents send to the hostel office, and the office's reply
CREATE TABLE parent_queries (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  parent_user_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NULL,
  topic VARCHAR(40) NOT NULL DEFAULT 'general',
  message TEXT NOT NULL,
  status ENUM('open','answered','closed') NOT NULL DEFAULT 'open',
  reply TEXT NULL,
  replied_by INT UNSIGNED NULL,
  replied_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_pq_parent (parent_user_id, created_at),
  KEY idx_pq_status (status, created_at),
  CONSTRAINT fk_pq_parent FOREIGN KEY (parent_user_id) REFERENCES users(id),
  CONSTRAINT fk_pq_student FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_pq_replied FOREIGN KEY (replied_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
