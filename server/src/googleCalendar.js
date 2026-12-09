import crypto from 'node:crypto';
import { q } from './db.js';

const CALENDAR_SCOPE = 'openid email https://www.googleapis.com/auth/calendar.events';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const CALENDAR_API = 'https://www.googleapis.com/calendar/v3';
const EVENTS_PATH = '/calendars/primary/events';
const TIME_ZONE = 'Africa/Nairobi';
const FORM_HEADERS = { 'Content-Type': 'application/x-www-form-urlencoded' };

// One place that describes each reminder source.
const SOURCES = {
  loans: {
    kind: 'loan',
    idCode: 'l',
    sql: 'SELECT id,name,due_date AS date,balance,reminder_time FROM loans WHERE user_id=$1',
    dateField: 'due_date',
    title: (name) => `Loan payment due: ${name}`,
    isActive: (row) => Number(row.balance) > 0,
  },
  savings: {
    kind: 'savings',
    idCode: 's',
    sql: 'SELECT id,name,target_date AS date,reminder_time FROM savings WHERE user_id=$1',
    dateField: 'target_date',
    title: (name) => `Savings goal date: ${name}`,
    isActive: () => true,
  },
};

/* ---------- config ---------- */

const callbackUri = () =>
  process.env.GOOGLE_REDIRECT_URI ||
  `http://localhost:${process.env.PORT || 4000}/api/calendar/google/callback`;

function encryptionKey() {
  const key = Buffer.from(process.env.GOOGLE_TOKEN_ENCRYPTION_KEY || '', 'base64');
  if (key.length !== 32) throw new Error('Google Calendar encryption key is not configured correctly');
  return key;
}

export const googleCalendarConfigured = () => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) return false;
  try {
    encryptionKey();
    const redirect = new URL(callbackUri());
    return process.env.NODE_ENV !== 'production' || redirect.protocol === 'https:';
  } catch {
    return false;
  }
};

/* ---------- crypto helpers ---------- */

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const base64url = (value) => Buffer.from(value).toString('base64url');

const secureCompare = (left, right) => {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
};

function encryptToken(token) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return {
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
  };
}

function decryptToken(connection) {
  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      encryptionKey(),
      Buffer.from(connection.refresh_token_iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(connection.refresh_token_tag, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(connection.refresh_token_ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new Error('Stored Google Calendar credentials could not be decrypted');
  }
}

/* ---------- OAuth flow ---------- */

export async function createGoogleAuthorization(userId) {
  if (!googleCalendarConfigured()) throw new Error('Google Calendar is not configured on the server');
  const { rows: users } = await q('SELECT email FROM users WHERE id=$1', [userId]);
  if (!users[0]?.email) throw new Error('Your account needs a valid email before connecting Google Calendar');

  const state = base64url(crypto.randomBytes(32));
  const verifier = base64url(crypto.randomBytes(48));
  const challenge = base64url(crypto.createHash('sha256').update(verifier).digest());

  await q('DELETE FROM google_oauth_states WHERE expires_at < now()');
  await q(
    `INSERT INTO google_oauth_states (state_hash,user_id,code_verifier,expires_at)
     VALUES ($1,$2,$3,now() + interval '10 minutes')`,
    [sha256(state), userId, verifier],
  );

  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: callbackUri(),
    response_type: 'code',
    scope: CALENDAR_SCOPE,
    login_hint: users[0].email,
    access_type: 'offline',
    include_granted_scopes: 'true',
    prompt: 'consent',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString();

  return { state, url: url.toString() };
}

export async function consumeGoogleOAuthState(queryState, cookieState) {
  if (!secureCompare(queryState, cookieState)) return null;
  const { rows } = await q(
    'DELETE FROM google_oauth_states WHERE state_hash=$1 AND expires_at > now() RETURNING user_id,code_verifier',
    [sha256(queryState)],
  );
  return rows[0] || null;
}

export async function discardGoogleOAuthState(state) {
  if (state) await q('DELETE FROM google_oauth_states WHERE state_hash=$1', [sha256(state)]);
}

async function tokenRequest(params) {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: FORM_HEADERS,
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      ...params,
    }),
  });
  const result = await response.json().catch(() => ({}));
  return { ok: response.ok, result };
}

export async function exchangeGoogleAuthorizationCode(code, verifier) {
  const { ok, result } = await tokenRequest({
    code,
    redirect_uri: callbackUri(),
    grant_type: 'authorization_code',
    code_verifier: verifier,
  });
  if (!ok) throw new Error('Google authorization could not be completed');
  return result;
}

export async function getVerifiedGoogleAccount(accessToken) {
  const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const identity = await response.json().catch(() => ({}));
  if (!response.ok || !identity.sub || !identity.email || identity.email_verified !== true) {
    throw new Error('Google did not provide a verified email address');
  }
  return { sub: identity.sub, email: identity.email.trim().toLowerCase() };
}

export async function revokeGoogleAuthorization(token) {
  if (!token) return;
  await fetch(REVOKE_URL, {
    method: 'POST',
    headers: FORM_HEADERS,
    body: new URLSearchParams({ token }),
  }).catch(() => {});
}

/* ---------- connection storage ---------- */

async function connectionFor(userId) {
  const { rows } = await q(
    `SELECT c.* FROM google_calendar_connections c JOIN users u ON u.id=c.user_id
     WHERE c.user_id=$1 AND lower(c.google_account_email)=lower(u.email)`,
    [userId],
  );
  return rows[0] || null;
}

export async function saveGoogleCalendarConnection(userId, refreshToken, identity) {
  if (!identity?.email || !identity?.sub) throw new Error('Google account identity could not be verified');
  const { rows: users } = await q('SELECT email FROM users WHERE id=$1', [userId]);
  if (!users[0]?.email || users[0].email.trim().toLowerCase() !== identity.email) {
    const error = new Error('Connect the Google account that uses your Elyon email address');
    error.code = 'GOOGLE_EMAIL_MISMATCH';
    throw error;
  }
  if (!refreshToken) {
    // Google only sends a refresh token on first consent; keep the existing one if we have it.
    const existing = await connectionFor(userId);
    if (existing) {
      await q('UPDATE google_calendar_connections SET google_account_email=$2,google_account_sub=$3,updated_at=now() WHERE user_id=$1', [userId, identity.email, identity.sub]);
      return;
    }
    throw new Error('Google did not provide offline calendar access; reconnect and approve access');
  }
  const { ciphertext, iv, tag } = encryptToken(refreshToken);
  await q(
    `INSERT INTO google_calendar_connections (user_id,refresh_token_ciphertext,refresh_token_iv,refresh_token_tag,google_account_email,google_account_sub)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (user_id) DO UPDATE SET
       refresh_token_ciphertext=EXCLUDED.refresh_token_ciphertext,
       refresh_token_iv=EXCLUDED.refresh_token_iv,
       refresh_token_tag=EXCLUDED.refresh_token_tag,
       google_account_email=EXCLUDED.google_account_email,
       google_account_sub=EXCLUDED.google_account_sub,
       updated_at=now()`,
    [userId, ciphertext, iv, tag, identity.email, identity.sub],
  );
}

export async function getGoogleCalendarStatus(userId) {
  const { rows } = await q('SELECT google_account_email FROM google_calendar_connections WHERE user_id=$1', [userId]);
  const { rows: users } = await q('SELECT email FROM users WHERE id=$1', [userId]);
  const googleEmail = rows[0]?.google_account_email || null;
  const emailMatches = Boolean(googleEmail && users[0]?.email && googleEmail.toLowerCase() === users[0].email.toLowerCase());
  return { configured: googleCalendarConfigured(), connected: Boolean(rows[0]) && emailMatches, googleEmail, emailMatches };
}

async function accessTokenFor(connection) {
  const { ok, result } = await tokenRequest({
    refresh_token: decryptToken(connection),
    grant_type: 'refresh_token',
  });
  if (!ok || !result.access_token) {
    throw new Error('Google Calendar authorization expired; reconnect your account');
  }
  return result.access_token;
}

async function refreshAccessToken(userId) {
  const connection = await connectionFor(userId);
  return connection ? accessTokenFor(connection) : null;
}

/* ---------- Calendar API ---------- */

// Returns { status, data }. 204/404/410 are returned (not thrown) so callers can branch on them.
async function calendarRequest(accessToken, path, method = 'GET', payload) {
  const response = await fetch(`${CALENDAR_API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(payload ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });

  if ([204, 404, 410].includes(response.status)) return { status: response.status };

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(`Google Calendar request failed (${method} ${response.status})`);
    error.status = response.status;
    throw error;
  }
  return { status: response.status, data };
}

/* ---------- reminder events ---------- */

// pg returns DATE columns as local-midnight Date objects; normalise everything to YYYY-MM-DD.
function toDateString(value) {
  if (!value) return null;
  if (value instanceof Date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  return String(value).slice(0, 10);
}

// Google event ids allow only 0-9 and a-v, so we use hex digits plus 'e', 'l' and 's'.
const hex8 = (n) => Number(n).toString(16).padStart(8, '0');
const eventIdFor = (userId, table, recordId) =>
  `e360${SOURCES[table].idCode}${hex8(userId)}${hex8(recordId)}`;
const itemPath = (userId, table, recordId) =>
  `${EVENTS_PATH}/${encodeURIComponent(eventIdFor(userId, table, recordId))}`;

function makeReminderEvent(userId, table, { id, name, date }, reminderTime) {
  const [hour, minute] = reminderTime.split(':').map(Number);
  const endMinute = hour * 60 + minute + 30;
  const endTime = `${String(Math.floor(endMinute / 60) % 24).padStart(2, '0')}:${String(endMinute % 60).padStart(2, '0')}:00`;
  const [year, month, day] = date.split('-').map(Number);
  const endDate = endMinute >= 1440
    ? new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10)
    : date;
  return {
    summary: SOURCES[table].title(name),
    description: 'Reminder from Elyon 360. Open Elyon 360 to review this item.',
    start: { dateTime: `${date}T${reminderTime}:00`, timeZone: TIME_ZONE },
    end: { dateTime: `${endDate}T${endTime}`, timeZone: TIME_ZONE },
    // The user's chosen time controls the event and same-day alert, with an advance reminder the day before.
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 1440 }, { method: 'popup', minutes: 0 }] },
    extendedProperties: {
      private: {
        elyon360: 'true',
        elyon360User: String(userId),
        elyon360Kind: SOURCES[table].kind,
        elyon360Record: String(id),
      },
    },
  };
}

async function upsertReminderEvent(accessToken, userId, table, record, reminderTime) {
  const event = makeReminderEvent(userId, table, record, reminderTime);
  const id = eventIdFor(userId, table, record.id);
  const path = itemPath(userId, table, record.id);
  // status: 'confirmed' also revives an event the user previously deleted from their calendar.
  const patch = () => calendarRequest(accessToken, path, 'PATCH', { ...event, status: 'confirmed' });

  if ((await patch()).status === 200) return;

  // Not found (404) or gone (410): create it.
  try {
    await calendarRequest(accessToken, `${EVENTS_PATH}?sendUpdates=none`, 'POST', { id, ...event });
  } catch (error) {
    if (error.status !== 409) throw error;
    // The id is already taken (created concurrently, or a deleted event still holds it): patch instead.
    if ((await patch()).status !== 200) throw new Error('Reminder event could not be restored');
  }
}

const deleteReminderEvent = (accessToken, userId, table, recordId) =>
  calendarRequest(accessToken, itemPath(userId, table, recordId), 'DELETE');

/* ---------- public sync API ---------- */

export async function syncUserReminders(userId) {
  const accessToken = await refreshAccessToken(userId);
  if (!accessToken) return { connected: false, synced: 0, failed: 0 };
  const { rows: preferences } = await q("SELECT to_char(reminder_time,'HH24:MI') AS reminder_time FROM user_reminder_settings WHERE user_id=$1", [userId]);
  const reminderTime = preferences[0]?.reminder_time || '09:00';

  let synced = 0;
  let failed = 0;

  for (const [table, source] of Object.entries(SOURCES)) {
    const { rows } = await q(source.sql, [userId]);
    for (const row of rows) {
      const date = toDateString(row.date);
      try {
        if (date && source.isActive(row)) {
          const itemReminderTime = toTimeString(row.reminder_time, reminderTime);
          await upsertReminderEvent(accessToken, userId, table, { id: row.id, name: row.name, date }, itemReminderTime);
          synced += 1;
        } else {
          await deleteReminderEvent(accessToken, userId, table, row.id); // clears stale reminders
        }
      } catch (error) {
        failed += 1;
        console.error(`${source.kind} calendar reminder sync failed:`, error.message);
      }
    }
  }
  return { connected: true, synced, failed };
}

export async function syncChangedReminder(userId, table, record) {
  const source = SOURCES[table];
  if (!source) return;
  const accessToken = await refreshAccessToken(userId);
  if (!accessToken) return;
  const { rows } = await q("SELECT to_char(reminder_time,'HH24:MI') AS reminder_time FROM user_reminder_settings WHERE user_id=$1", [userId]);
  const reminderTime = rows[0]?.reminder_time || '09:00';

  const date = toDateString(record[source.dateField]);
  if (!date || !source.isActive(record)) {
    await deleteReminderEvent(accessToken, userId, table, record.id);
    return;
  }
  const itemReminderTime = toTimeString(record.reminder_time, reminderTime);
  await upsertReminderEvent(accessToken, userId, table, { id: record.id, name: record.name, date }, itemReminderTime);
}

function toTimeString(value, fallback) {
  const normalized = String(value || '').slice(0, 5);
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(normalized) ? normalized : fallback;
}

export async function removeChangedReminder(userId, table, recordId) {
  if (!SOURCES[table]) return;
  const accessToken = await refreshAccessToken(userId);
  if (!accessToken) return;
  await deleteReminderEvent(accessToken, userId, table, recordId);
}

export async function disconnectGoogleCalendar(userId) {
  const { rows } = await q('SELECT * FROM google_calendar_connections WHERE user_id=$1', [userId]);
  const connection = rows[0] || null;
  if (!connection) return { eventsRemoved: true };

  const refreshToken = decryptToken(connection);
  let eventsRemoved = true;

  try {
    const accessToken = await accessTokenFor(connection);
    for (const [table, source] of Object.entries(SOURCES)) {
      const { rows } = await q(source.sql, [userId]);
      for (const row of rows) {
        try { await deleteReminderEvent(accessToken, userId, table, row.id); }
        catch { eventsRemoved = false; }
      }
    }
  } catch {
    eventsRemoved = false;
  }

  const revoked = await fetch(REVOKE_URL, {
    method: 'POST',
    headers: FORM_HEADERS,
    body: new URLSearchParams({ token: refreshToken }),
  });
  if (!revoked.ok && revoked.status >= 500) {
    throw new Error('Google could not revoke Calendar access right now');
  }

  await q('DELETE FROM google_calendar_connections WHERE user_id=$1', [userId]);
  return { eventsRemoved };
}
