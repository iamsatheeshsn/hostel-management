-- The college's name, used in e-mails, asset labels and page headers. Only replaces the placeholder,
-- so a name already set in Admin -> Settings is kept.
UPDATE settings SET `value` = 'College of Architecture Trivandrum' WHERE `key` = 'college_name' AND `value` IN ('College Hostel', '');
