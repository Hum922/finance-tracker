CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin','user')),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  currency      TEXT NOT NULL DEFAULT 'KES',
  token_version INTEGER NOT NULL DEFAULT 0,
  google_sub    TEXT UNIQUE,
  reminder_time TIME NOT NULL DEFAULT '09:00',
  requires_password_setup BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reminder_time TIME NOT NULL DEFAULT '09:00';
ALTER TABLE users ADD COLUMN IF NOT EXISTS requires_password_setup BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS user_password_setup_tokens (
  id          BIGSERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_user_password_setup_tokens_user ON user_password_setup_tokens(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS user_reminder_settings (
  user_id       INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  reminder_time TIME NOT NULL DEFAULT '09:00',
  time_zone     TEXT NOT NULL DEFAULT 'Africa/Nairobi',
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS google_signin_states (
  state_hash TEXT PRIMARY KEY,
  code_verifier TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_google_signin_states_expiry ON google_signin_states(expires_at);

CREATE TABLE IF NOT EXISTS password_reset_otps (
  id          BIGSERIAL PRIMARY KEY,
  user_id     INTEGER REFERENCES users(id) ON DELETE CASCADE,
  email_hash  TEXT NOT NULL,
  ip_hash     TEXT NOT NULL,
  code_hash   TEXT,
  attempts    INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  expires_at  TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_reset_email_created ON password_reset_otps(email_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reset_ip_created ON password_reset_otps(ip_hash, created_at DESC);

CREATE TABLE IF NOT EXISTS transactions (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        TEXT NOT NULL CHECK (type IN ('income','expense')),
  category    TEXT NOT NULL,
  amount      NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
  description TEXT,
  date        DATE NOT NULL DEFAULT CURRENT_DATE
);
CREATE INDEX IF NOT EXISTS idx_tx_user_date ON transactions(user_id, date);

CREATE TABLE IF NOT EXISTS investments (
  id              SERIAL PRIMARY KEY,
  user_id         INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  type            TEXT NOT NULL DEFAULT 'stocks',
  amount_invested NUMERIC(14,2) NOT NULL CHECK (amount_invested >= 0),
  current_value   NUMERIC(14,2) NOT NULL CHECK (current_value >= 0),
  start_date      DATE NOT NULL DEFAULT CURRENT_DATE,
  notes           TEXT
);

CREATE TABLE IF NOT EXISTS savings (
  id             SERIAL PRIMARY KEY,
  user_id        INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  current_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  target_amount  NUMERIC(14,2) NOT NULL DEFAULT 0,
  interest_rate  NUMERIC(6,2) NOT NULL DEFAULT 0,
  target_date    DATE,
  reminder_time TIME NOT NULL DEFAULT '09:00'
);
ALTER TABLE savings ADD COLUMN IF NOT EXISTS reminder_time TIME NOT NULL DEFAULT '09:00';

CREATE TABLE IF NOT EXISTS loans (
  id              SERIAL PRIMARY KEY,
  user_id         INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  lender          TEXT,
  principal       NUMERIC(14,2) NOT NULL CHECK (principal >= 0),
  balance         NUMERIC(14,2) NOT NULL CHECK (balance >= 0),
  interest_rate   NUMERIC(6,2) NOT NULL DEFAULT 0,
  monthly_payment NUMERIC(14,2) NOT NULL DEFAULT 0,
  due_date        DATE,
  reminder_time   TIME NOT NULL DEFAULT '09:00'
);
ALTER TABLE loans ADD COLUMN IF NOT EXISTS reminder_time TIME NOT NULL DEFAULT '09:00';

CREATE TABLE IF NOT EXISTS google_oauth_states (
  state_hash    TEXT PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_verifier TEXT NOT NULL,
  expires_at    TIMESTAMPTZ NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_google_oauth_states_expiry ON google_oauth_states(expires_at);

CREATE TABLE IF NOT EXISTS google_calendar_connections (
  user_id                 INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_ciphertext TEXT NOT NULL,
  refresh_token_iv         TEXT NOT NULL,
  refresh_token_tag        TEXT NOT NULL,
  google_account_email     TEXT,
  google_account_sub       TEXT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);
