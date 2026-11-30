-- New role: Hostel Staff (gate check-out / check-in, read-only students & rooms, WhatsApp queue)
ALTER TABLE users MODIFY role ENUM('admin','warden','canteen','staff','student','parent') NOT NULL;
ALTER TABLE notifications MODIFY recipient_type ENUM('parent','student','admin','warden','canteen','staff') NOT NULL;
