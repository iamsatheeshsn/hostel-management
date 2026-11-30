-- Phase 3: canteen inventory (items, suppliers, purchases with bills, stock ledger), weekly menu, production & waste

CREATE TABLE item_categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  sort_order TINYINT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_item_cat_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO item_categories (name, sort_order) VALUES
  ('Vegetables', 1), ('Fish', 2), ('Meat & Chicken', 3), ('Rice & Grains', 4), ('Pulses', 5),
  ('Spices & Masala', 6), ('Oil', 7), ('Dairy', 8), ('Eggs', 9), ('Groceries', 10), ('Gas & Fuel', 11), ('Others', 12);

CREATE TABLE inventory_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  unit ENUM('kg','litre','nos','packet','dozen','cylinder') NOT NULL DEFAULT 'kg',
  min_stock DECIMAL(10,2) NOT NULL DEFAULT 0,
  perishable TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_items_name (name),
  CONSTRAINT fk_items_category FOREIGN KEY (category_id) REFERENCES item_categories(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE suppliers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  contact_person VARCHAR(120) NULL,
  phone VARCHAR(20) NULL,
  gstin VARCHAR(20) NULL,
  address VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_suppliers_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE purchases (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  purchase_date DATE NOT NULL,
  supplier_id INT UNSIGNED NULL,
  bill_no VARCHAR(40) NULL,
  payment_mode ENUM('cash','upi','bank','credit') NOT NULL DEFAULT 'cash',
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  no_bill_reason VARCHAR(255) NULL,
  notes VARCHAR(255) NULL,
  status ENUM('pending','verified') NOT NULL DEFAULT 'pending',
  verified_by INT UNSIGNED NULL,
  verified_at DATETIME NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_purchases_date (purchase_date),
  CONSTRAINT fk_purchases_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL,
  CONSTRAINT fk_purchases_verified FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_purchases_created FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE purchase_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  purchase_id INT UNSIGNED NOT NULL,
  item_id INT UNSIGNED NOT NULL,
  quantity DECIMAL(10,3) NOT NULL,
  rate DECIMAL(10,2) NOT NULL DEFAULT 0,
  amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  CONSTRAINT ck_pi_qty CHECK (quantity > 0),
  CONSTRAINT fk_pi_purchase FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE CASCADE,
  CONSTRAINT fk_pi_item FOREIGN KEY (item_id) REFERENCES inventory_items(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE purchase_bills (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  purchase_id INT UNSIGNED NOT NULL,
  file_path VARCHAR(255) NOT NULL,
  original_name VARCHAR(200) NOT NULL,
  mime VARCHAR(60) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  uploaded_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bills_purchase FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE CASCADE,
  CONSTRAINT fk_bills_user FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Stock ledger: current stock of an item = SUM(qty_change)
CREATE TABLE stock_transactions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  item_id INT UNSIGNED NOT NULL,
  txn_date DATE NOT NULL,
  type ENUM('opening','purchase','issue','spoiled','damaged','expired','correction') NOT NULL,
  qty_change DECIMAL(10,3) NOT NULL,
  meal_code VARCHAR(20) NULL,
  purchase_id INT UNSIGNED NULL,
  reason VARCHAR(255) NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_stock_item (item_id, txn_date),
  KEY ix_stock_date (txn_date, type),
  CONSTRAINT fk_stock_item FOREIGN KEY (item_id) REFERENCES inventory_items(id),
  CONSTRAINT fk_stock_meal FOREIGN KEY (meal_code) REFERENCES meal_types(code),
  CONSTRAINT fk_stock_purchase FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE CASCADE,
  CONSTRAINT fk_stock_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Weekly menu: weekday 1 = Monday … 7 = Sunday, dishes separated by commas
CREATE TABLE weekly_menu (
  weekday TINYINT NOT NULL,
  meal_code VARCHAR(20) NOT NULL,
  dishes VARCHAR(255) NOT NULL DEFAULT '',
  PRIMARY KEY (weekday, meal_code),
  CONSTRAINT ck_menu_weekday CHECK (weekday BETWEEN 1 AND 7),
  CONSTRAINT fk_menu_meal FOREIGN KEY (meal_code) REFERENCES meal_types(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Cooked food per dish per meal: waste = prepared - used
CREATE TABLE food_production (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  prod_date DATE NOT NULL,
  meal_code VARCHAR(20) NOT NULL,
  dish VARCHAR(80) NOT NULL,
  prepared_kg DECIMAL(8,2) NOT NULL,
  used_kg DECIMAL(8,2) NOT NULL,
  waste_kg DECIMAL(8,2) AS (prepared_kg - used_kg) STORED,
  waste_reason ENUM('over_production','students_absent','quality_issue','spoiled','other') NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_prod_date (prod_date, meal_code),
  CONSTRAINT ck_prod_used CHECK (used_kg >= 0 AND used_kg <= prepared_kg),
  CONSTRAINT fk_prod_meal FOREIGN KEY (meal_code) REFERENCES meal_types(code),
  CONSTRAINT fk_prod_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Plate / bin waste weighed after a meal (separate from cooked leftovers)
CREATE TABLE plate_waste (
  waste_date DATE NOT NULL,
  meal_code VARCHAR(20) NOT NULL,
  kg DECIMAL(8,2) NOT NULL,
  created_by INT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (waste_date, meal_code),
  CONSTRAINT fk_plate_meal FOREIGN KEY (meal_code) REFERENCES meal_types(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
