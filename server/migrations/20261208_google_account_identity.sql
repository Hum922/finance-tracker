ALTER TABLE google_calendar_connections
  ADD COLUMN IF NOT EXISTS google_account_email TEXT,
  ADD COLUMN IF NOT EXISTS google_account_sub TEXT;
