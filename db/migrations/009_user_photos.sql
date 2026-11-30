-- Profile photos for every account (staff, wardens, canteen, asset managers, admins, parents).
-- Students keep using students.photo_path, which only the hostel office can change.
ALTER TABLE users
  ADD COLUMN photo_path VARCHAR(255) NULL AFTER mobile,
  ADD COLUMN photo_updated_at DATETIME NULL AFTER photo_path;
