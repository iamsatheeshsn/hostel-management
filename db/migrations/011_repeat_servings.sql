-- Meals have no limit: a student may be served the same meal more than once (coming back for more).
-- Each serving is its own row, numbered 1, 2, 3… per student, date and meal. Serving 1 is the meal
-- itself (counted as "served" / attendance); later ones are repeat servings.
ALTER TABLE meal_servings ADD COLUMN serving_no TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER meal_code;
ALTER TABLE meal_servings ADD UNIQUE KEY uq_serving_no (student_id, meal_date, meal_code, serving_no);
ALTER TABLE meal_servings DROP INDEX uq_serving;
