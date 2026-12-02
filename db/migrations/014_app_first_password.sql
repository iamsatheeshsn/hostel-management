-- Sign-in with a temporary password now forces the person to choose their own (users.must_change_password).
-- Until now the flag was never checked, and every student and parent was created with it set, even the
-- demo accounts with a known password. Clear it once for existing student and parent logins; from now on
-- it is set when the office resets a password (and for new accounts, whose random password is never shown).
UPDATE users SET must_change_password = 0 WHERE role IN ('student', 'parent');
