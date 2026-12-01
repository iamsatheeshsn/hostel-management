-- The student's meal QR changes every 10 seconds (was 30). The scanner accepts a code from up to two
-- slots either side (±20 s) so a phone whose clock is slightly off still works; a screenshot stops
-- working within about 30 seconds.
UPDATE settings SET `value` = '10' WHERE `key` = 'qr_slot_seconds';
UPDATE settings SET `value` = '2' WHERE `key` = 'qr_skew_slots';
