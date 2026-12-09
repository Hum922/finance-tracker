ALTER TABLE loans ADD COLUMN IF NOT EXISTS reminder_time TIME NOT NULL DEFAULT '09:00';
ALTER TABLE savings ADD COLUMN IF NOT EXISTS reminder_time TIME NOT NULL DEFAULT '09:00';

UPDATE loans AS l
SET reminder_time = s.reminder_time
FROM user_reminder_settings AS s
WHERE s.user_id = l.user_id;

UPDATE savings AS s
SET reminder_time = u.reminder_time
FROM user_reminder_settings AS u
WHERE u.user_id = s.user_id;
