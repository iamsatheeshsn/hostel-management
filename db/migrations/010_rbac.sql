-- Role-based access control (RBAC).
-- Every staff-side account has a role. The five built-in roles (one per portal) are kept; admins can
-- also create custom roles (e.g. Accountant) that sign in through one of those portals. Each role has
-- View / Add / Edit / Delete permissions per screen ("module", see lib/rbac-catalog.ts).
-- The built-in Administrator role always has full access; its permissions are not stored.

CREATE TABLE roles (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  portal ENUM('admin','warden','canteen','staff','asset') NOT NULL,
  system_key ENUM('admin','warden','canteen','staff','asset') NULL,
  color VARCHAR(20) NOT NULL DEFAULT 'slate',
  description VARCHAR(255) NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_roles_name (name),
  UNIQUE KEY uq_roles_system (system_key),
  CONSTRAINT fk_roles_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE role_permissions (
  role_id INT UNSIGNED NOT NULL,
  module VARCHAR(40) NOT NULL,
  can_view TINYINT(1) NOT NULL DEFAULT 0,
  can_add TINYINT(1) NOT NULL DEFAULT 0,
  can_edit TINYINT(1) NOT NULL DEFAULT 0,
  can_delete TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (role_id, module),
  CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A custom role for the account; NULL means the built-in role of its portal (users.role)
ALTER TABLE users
  ADD COLUMN role_id INT UNSIGNED NULL AFTER role,
  ADD KEY ix_users_role_id (role_id),
  ADD CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id);

INSERT INTO roles (name, portal, system_key, color, description) VALUES
  ('Administrator', 'admin', 'admin', 'ink', 'Full access to every screen, including roles and permissions. This cannot be changed.'),
  ('Warden', 'warden', 'warden', 'violet', 'Night round, gate movement, complaints and WhatsApp messages to parents.'),
  ('Canteen staff', 'canteen', 'canteen', 'amber', 'Meal scanner, stock, food waste and the weekly menu.'),
  ('Hostel staff', 'staff', 'staff', 'sky', 'Gate check-out and check-in, students and rooms (read-only) and WhatsApp messages to parents.'),
  ('Asset manager', 'asset', 'asset', 'green', 'Asset register, locations, labels, and asset types and places.');

-- Defaults match what each portal could do before roles were editable
INSERT INTO role_permissions (role_id, module, can_view, can_add, can_edit, can_delete)
SELECT r.id, p.module, p.v, p.a, p.e, p.d
  FROM roles r
  JOIN (
    SELECT 'warden' AS k, 'headcount' AS module, 1 AS v, 0 AS a, 1 AS e, 0 AS d
    UNION ALL SELECT 'warden', 'leave', 1, 1, 0, 0
    UNION ALL SELECT 'warden', 'complaints', 1, 0, 1, 0
    UNION ALL SELECT 'warden', 'whatsapp', 1, 0, 1, 0
    UNION ALL SELECT 'canteen', 'scanner', 1, 0, 0, 0
    UNION ALL SELECT 'canteen', 'inventory', 1, 1, 1, 1
    UNION ALL SELECT 'canteen', 'waste', 1, 1, 0, 0
    UNION ALL SELECT 'canteen', 'meals', 1, 0, 1, 0
    UNION ALL SELECT 'staff', 'leave', 1, 1, 0, 0
    UNION ALL SELECT 'staff', 'students', 1, 0, 0, 0
    UNION ALL SELECT 'staff', 'rooms', 1, 0, 0, 0
    UNION ALL SELECT 'staff', 'whatsapp', 1, 0, 1, 0
    UNION ALL SELECT 'asset', 'assets', 1, 1, 1, 0
  ) p ON p.k = r.system_key;
