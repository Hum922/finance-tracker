CREATE TABLE IF NOT EXISTS user_reminder_settings (
  user_id       INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  reminder_time TIME NOT NULL DEFAULT '09:00',
  time_zone     TEXT NOT NULL DEFAULT 'Africa/Nairobi',
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO user_reminder_settings (user_id)
SELECT id FROM users
ON CONFLICT (user_id) DO NOTHING;
