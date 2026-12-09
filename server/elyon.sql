-- 001_init_elyon_360.sql
-- Production schema for elyon_360. Run ONCE as elyon_owner (not as the app user).
--   psql -U elyon_owner -h localhost -d elyon_360 -v ON_ERROR_STOP=1 -1 -f 001_init_elyon_360.sql
-- Plain CREATE TABLE (no IF NOT EXISTS): if something already exists, it fails loudly
-- instead of silently leaving a half-matching schema.

-- ---------------------------------------------------------------
-- Migration tracking
-- ---------------------------------------------------------------
CREATE TABLE schema_migrations (
  version    TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------
-- Users and auth
-- ---------------------------------------------------------------
CREATE TABLE users (
  id                      SERIAL PRIMARY KEY,
  name                    TEXT NOT NULL,
  email                   TEXT NOT NULL UNIQUE,
  password_hash           TEXT NOT NULL,
  role                    TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin','user')),
  is_active               BOOLEAN NOT NULL DEFAULT TRUE,
  currency                TEXT NOT NULL DEFAULT 'KES' CHECK (currency ~ '^[A-Z]{3}$'),
  token_version           INTEGER NOT NULL DEFAULT 0,
  google_sub              TEXT UNIQUE,
  reminder_time           TIME NOT NULL DEFAULT '09:00',
  requires_password_setup BOOLEAN NOT NULL DEFAULT FALSE,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- The app must lower-case emails before insert/lookup
  CONSTRAINT users_email_lowercase CHECK (email = lower(email))
);

CREATE TABLE user_password_setup_tokens (
  id          BIGSERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_user_password_setup_tokens_user ON user_password_setup_tokens(user_id, created_at DESC);
CREATE INDEX idx_user_password_setup_tokens_expiry ON user_password_setup_tokens(expires_at);

CREATE TABLE user_reminder_settings (
  user_id       INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  reminder_time TIME NOT NULL DEFAULT '09:00',
  time_zone     TEXT NOT NULL DEFAULT 'Africa/Nairobi',
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE google_signin_states (
  state_hash    TEXT PRIMARY KEY,
  code_verifier TEXT NOT NULL,
  expires_at    TIMESTAMPTZ NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_google_signin_states_expiry ON google_signin_states(expires_at);

CREATE TABLE password_reset_otps (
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
CREATE INDEX idx_reset_email_created ON password_reset_otps(email_hash, created_at DESC);
CREATE INDEX idx_reset_ip_created    ON password_reset_otps(ip_hash, created_at DESC);
CREATE INDEX idx_reset_user          ON password_reset_otps(user_id);
CREATE INDEX idx_reset_expiry        ON password_reset_otps(expires_at);

-- ---------------------------------------------------------------
-- Finance data
-- ---------------------------------------------------------------
CREATE TABLE transactions (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        TEXT NOT NULL CHECK (type IN ('income','expense')),
  category    TEXT NOT NULL,
  amount      NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
  description TEXT,
  date        DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_tx_user_date      ON transactions(user_id, date DESC);
CREATE INDEX idx_tx_user_type_date ON transactions(user_id, type, date DESC);

CREATE TABLE investments (
  id              SERIAL PRIMARY KEY,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  type            TEXT NOT NULL DEFAULT 'stocks',
  amount_invested NUMERIC(14,2) NOT NULL CHECK (amount_invested >= 0),
  current_value   NUMERIC(14,2) NOT NULL CHECK (current_value >= 0),
  start_date      DATE NOT NULL DEFAULT CURRENT_DATE,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_investments_user ON investments(user_id);

CREATE TABLE savings (
  id             SERIAL PRIMARY KEY,
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  current_amount NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (current_amount >= 0),
  target_amount  NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (target_amount >= 0),
  interest_rate  NUMERIC(6,2)  NOT NULL DEFAULT 0 CHECK (interest_rate BETWEEN 0 AND 100),
  target_date    DATE,
  reminder_time  TIME NOT NULL DEFAULT '09:00',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_savings_user ON savings(user_id);

CREATE TABLE loans (
  id              SERIAL PRIMARY KEY,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  lender          TEXT,
  principal       NUMERIC(14,2) NOT NULL CHECK (principal >= 0),
  balance         NUMERIC(14,2) NOT NULL CHECK (balance >= 0),
  interest_rate   NUMERIC(6,2)  NOT NULL DEFAULT 0 CHECK (interest_rate BETWEEN 0 AND 100),
  monthly_payment NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (monthly_payment >= 0),
  due_date        DATE,
  reminder_time   TIME NOT NULL DEFAULT '09:00',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_loans_user ON loans(user_id);

-- ---------------------------------------------------------------
-- Google integrations
-- ---------------------------------------------------------------
CREATE TABLE google_oauth_states (
  state_hash    TEXT PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_verifier TEXT NOT NULL,
  expires_at    TIMESTAMPTZ NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_google_oauth_states_user   ON google_oauth_states(user_id);
CREATE INDEX idx_google_oauth_states_expiry ON google_oauth_states(expires_at);

CREATE TABLE google_calendar_connections (
  user_id                  INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_ciphertext TEXT NOT NULL,
  refresh_token_iv         TEXT NOT NULL,
  refresh_token_tag        TEXT NOT NULL,
  google_account_email     TEXT,
  google_account_sub       TEXT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------
-- Permissions
-- elyon_app and elyon_readonly already received default privileges on tables
-- and sequences that elyon_owner creates (ALTER DEFAULT PRIVILEGES step).
-- Tighten the sensitive tables:
-- ---------------------------------------------------------------
REVOKE ALL ON schema_migrations FROM elyon_app, elyon_readonly;

-- Readonly/reporting role must never see credentials, tokens or OTPs
REVOKE ALL ON users,
              user_password_setup_tokens,
              password_reset_otps,
              google_signin_states,
              google_oauth_states,
              google_calendar_connections
  FROM elyon_readonly;

-- ...but may read non-sensitive user columns for reports
GRANT SELECT (id, name, role, is_active, currency, created_at) ON users TO elyon_readonly;

INSERT INTO schema_migrations(version) VALUES ('001_init_elyon_360');