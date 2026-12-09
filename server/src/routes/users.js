import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { pool, q } from '../db.js';
import { sendUserPasswordSetupEmail } from '../email.js';

const r = Router();
const cols = 'id, name, email, role, is_active, currency, requires_password_setup, created_at';
const ADMIN_CHANGE_LOCK = 'elyon360-admin-user-state';

const lockAdminChanges = (client) => client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [ADMIN_CHANGE_LOCK]);
const parseId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

r.get('/', async (_req, res) => {
  const { rows } = await q(`SELECT ${cols} FROM users ORDER BY id`);
  res.json(rows);
});

r.post('/', async (req, res) => {
  const { name, email, role = 'user' } = req.body;
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 254)
    return res.status(400).json({ error: 'Enter a name and valid email address' });
  if (!['admin', 'user'].includes(role)) return res.status(400).json({ error: 'Choose a valid user role' });
  const placeholderHash = await bcrypt.hash(crypto.randomBytes(48).toString('base64url'), 10);
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const client = await pool.connect();
  let createdUser;
  try {
    await client.query('BEGIN');
    await lockAdminChanges(client);
    const { rows } = await client.query(
      `INSERT INTO users (name,email,password_hash,role,requires_password_setup)
       VALUES ($1,$2,$3,$4,true) RETURNING ${cols}`,
      [String(name).trim().slice(0, 200), normalizedEmail, placeholderHash, role],
    );
    createdUser = rows[0];
    await client.query(
      "INSERT INTO user_password_setup_tokens (user_id,token_hash,expires_at) VALUES ($1,$2,now()+interval '24 hours')",
      [createdUser.id, tokenHash],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }

  try {
    const setupUrl = new URL('/set-password', process.env.CLIENT_ORIGIN || 'http://localhost:5173');
    setupUrl.hash = new URLSearchParams({ token: rawToken }).toString();
    await sendUserPasswordSetupEmail(createdUser.email, createdUser.name, setupUrl.toString());
    return res.status(201).json({ user: createdUser, setupEmailSent: true });
  } catch (error) {
    console.error('New user setup email delivery failed:', error.message);
    return res.status(201).json({ user: createdUser, setupEmailSent: false });
  }
});

r.post('/:id/send-setup-link', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid user id' });
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const client = await pool.connect();
  let target;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT id,name,email,is_active,requires_password_setup FROM users WHERE id=$1 FOR UPDATE',
      [id],
    );
    target = rows[0];
    if (!target) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'User not found' });
    }
    if (!target.is_active || !target.requires_password_setup) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'A setup link is only available for an active account pending password setup' });
    }
    await client.query('UPDATE user_password_setup_tokens SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL', [id]);
    await client.query(
      "INSERT INTO user_password_setup_tokens (user_id,token_hash,expires_at) VALUES ($1,$2,now()+interval '24 hours')",
      [id, tokenHash],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }

  try {
    const setupUrl = new URL('/set-password', process.env.CLIENT_ORIGIN || 'http://localhost:5173');
    setupUrl.hash = new URLSearchParams({ token: rawToken }).toString();
    await sendUserPasswordSetupEmail(target.email, target.name, setupUrl.toString());
    return res.json({ setupEmailSent: true });
  } catch (error) {
    console.error('User setup email delivery failed:', error.message);
    return res.status(502).json({ error: 'Setup link could not be emailed. Try sending a new link.' });
  }
});

r.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid user id' });
  const { name, email, role, is_active, password, confirm_password } = req.body;
  if (role !== undefined && !['admin', 'user'].includes(role)) return res.status(400).json({ error: 'Choose a valid user role' });
  let active;
  if (is_active !== undefined) {
    if (is_active === true || is_active === 'true') active = true;
    else if (is_active === false || is_active === 'false') active = false;
    else return res.status(400).json({ error: 'Choose a valid account status' });
  }
  const hasPassword = password !== undefined && password !== '';
  if (hasPassword && (typeof password !== 'string' || password.length < 8 || password.length > 128))
    return res.status(400).json({ error: 'Password must be 8 to 128 characters' });
  if (hasPassword && password !== confirm_password) return res.status(400).json({ error: 'Passwords do not match' });
  if (!hasPassword && confirm_password) return res.status(400).json({ error: 'Enter a password to confirm' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockAdminChanges(client);
    const { rows: targets } = await client.query('SELECT id, role, is_active FROM users WHERE id=$1 FOR UPDATE', [id]);
    const target = targets[0];
    if (!target) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'User not found' });
    }
    const nextRole = role ?? target.role;
    const nextActive = active ?? target.is_active;
    if (target.requires_password_setup && email && String(email).trim().toLowerCase() !== target.email) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Email cannot be changed while password setup is pending. Send a new account invitation to the correct address.' });
    }
    if (id === req.user.id && (nextRole !== 'admin' || !nextActive)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: "You can't demote or deactivate your own account" });
    }
    if (target.role === 'admin' && target.is_active && (nextRole !== 'admin' || !nextActive)) {
      const { rows: admins } = await client.query("SELECT id FROM users WHERE role='admin' AND is_active=true ORDER BY id FOR UPDATE");
      if (admins.length <= 1) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'The last active admin account cannot be demoted or deactivated' });
      }
    }
    const hash = hasPassword ? await bcrypt.hash(password, 10) : null;
    const { rows } = await client.query(
      `UPDATE users SET
         name = COALESCE($2, name), email = COALESCE(lower($3), email),
         role = COALESCE($4, role), is_active = COALESCE($5::boolean, is_active),
         password_hash = COALESCE($6, password_hash),
         requires_password_setup = CASE WHEN $6::text IS NOT NULL THEN false ELSE requires_password_setup END,
         token_version = token_version + CASE
           WHEN $6::text IS NOT NULL OR ($5::boolean IS NOT NULL AND $5::boolean IS DISTINCT FROM is_active) THEN 1 ELSE 0 END
       WHERE id = $1 RETURNING ${cols}`,
      [id, name || null, email || null, role || null, active ?? null, hash],
    );
    if (hasPassword) await client.query('UPDATE user_password_setup_tokens SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL', [id]);
    if (active === false) await client.query('UPDATE user_password_setup_tokens SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL', [id]);
    await client.query('COMMIT');
    res.json(rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
});

r.post('/:id/reset-password', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid user id' });
  const { password, confirmPassword } = req.body;
  if (typeof password !== 'string' || password.length < 8 || password.length > 128)
    return res.status(400).json({ error: 'Password must be 8 to 128 characters' });
  if (password !== confirmPassword) return res.status(400).json({ error: 'Passwords do not match' });
  const hash = await bcrypt.hash(password, 10);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('UPDATE users SET password_hash=$1, token_version=token_version+1, requires_password_setup=false WHERE id=$2 RETURNING id', [hash, id]);
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'User not found' });
    }
    await client.query('UPDATE user_password_setup_tokens SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL', [id]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
  res.json({ ok: true });
});

async function changeAccountStatus(req, res, nextStatus) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid user id' });
  if (!nextStatus && id === req.user.id) return res.status(400).json({ error: "You can't deactivate your own account" });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockAdminChanges(client);
    const { rows: targets } = await client.query('SELECT id, role, is_active FROM users WHERE id=$1 FOR UPDATE', [id]);
    const target = targets[0];
    if (!target) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'User not found' });
    }
    if (target.is_active === nextStatus) {
      await client.query('COMMIT');
      return res.json({ id, is_active: target.is_active });
    }
    if (!nextStatus && target.role === 'admin' && target.is_active) {
      const { rows: admins } = await client.query("SELECT id FROM users WHERE role='admin' AND is_active=true ORDER BY id FOR UPDATE");
      if (admins.length <= 1) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'The last active admin account cannot be deactivated' });
      }
    }
    const { rows } = await client.query(
      'UPDATE users SET is_active=$1, token_version=token_version+1 WHERE id=$2 RETURNING id, is_active',
      [nextStatus, id],
    );
    if (!nextStatus) await client.query('UPDATE user_password_setup_tokens SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL', [id]);
    await client.query('COMMIT');
    return res.json(rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

r.post('/:id/deactivate', (req, res, next) => changeAccountStatus(req, res, false).catch(next));
r.post('/:id/activate', (req, res, next) => changeAccountStatus(req, res, true).catch(next));

export default r;
