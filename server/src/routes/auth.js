import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { pool, q } from '../db.js';
import { sign, auth } from '../auth.js';
import { createAccountWithBootstrapRole } from '../accounts.js';
import { clearSessionCookie, clearRateLimit, clientAddress, rateLimit, setSessionCookie } from '../security.js';
import { sendPasswordResetEmail, sendWelcomeEmail } from '../email.js';

const r = Router();
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, currency: u.currency });
const googleStateCookie = 'elyon_google_signin_state';
const googleCallbackUri = () => process.env.GOOGLE_SIGN_IN_REDIRECT_URI || `http://localhost:${process.env.PORT || 4000}/api/auth/google/callback`;
const googleAuthConfigured = () => {
  try {
    const callback = new URL(googleCallbackUri());
    return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
      && (process.env.NODE_ENV !== 'production' || callback.protocol === 'https:');
  } catch { return false; }
};
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const b64url = (value) => Buffer.from(value).toString('base64url');
const digest = (value) => crypto.createHmac('sha256', process.env.OTP_SECRET).update(value).digest('hex');
const emailSubject = (req) => String(req.body?.email || '').trim().toLowerCase();
const byIp = (scope, max, seconds) => rateLimit(scope, clientAddress, max, seconds);
const byEmail = (scope, max, seconds) => rateLimit(scope, emailSubject, max, seconds);
const safeEqual = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a, 'hex'); const right = Buffer.from(b, 'hex');
  return left.length === right.length && left.length > 0 && crypto.timingSafeEqual(left, right);
};

r.post('/password-reset/request', byIp('reset-request-ip', 10, 900), byEmail('reset-request-email', 3, 900), async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return res.status(400).json({ error: 'Enter a valid email address' });
  const emailHash = digest(`email:${email}`);
  const ipHash = digest(`ip:${req.ip || 'unknown'}`);
  const { rows: limited } = await q(`
    SELECT COUNT(*)::int AS n FROM password_reset_otps
    WHERE created_at > now() - interval '15 minutes' AND (email_hash=$1 OR ip_hash=$2)
  `, [emailHash, ipHash]);
  if (limited[0].n >= 10) return res.json({ message: 'If an account exists for that email, a reset code will be sent.' });
  const { rows: users } = await q('SELECT id, email FROM users WHERE email=lower($1) AND is_active=true', [email]);
  const user = users[0];
  const code = user ? String(crypto.randomInt(0, 1000000)).padStart(6, '0') : null;
  await q('UPDATE password_reset_otps SET consumed_at=now() WHERE email_hash=$1 AND consumed_at IS NULL', [emailHash]);
  const { rows: request } = await q(`
    INSERT INTO password_reset_otps (user_id,email_hash,ip_hash,code_hash,expires_at)
    VALUES ($1,$2,$3,$4,now()+interval '10 minutes') RETURNING id
  `, [user?.id ?? null, emailHash, ipHash, code ? digest(`code:${emailHash}:${code}`) : null]);
  if (user) {
    try { await sendPasswordResetEmail(user.email, code); }
    catch (error) {
      await q('UPDATE password_reset_otps SET consumed_at=now(), code_hash=NULL WHERE id=$1', [request[0].id]);
      console.error('Password reset email delivery failed:', error.message);
    }
  }
  res.json({ message: 'If an account exists for that email, a reset code will be sent.' });
});

r.post('/password-reset/verify', byIp('reset-verify-ip', 30, 900), byEmail('reset-verify-email', 10, 900), async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const code = String(req.body?.code || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code))
    return res.status(400).json({ error: 'That reset code is invalid or expired. Request a new code to continue.' });
  const emailHash = digest(`email:${email}`);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(`
      SELECT * FROM password_reset_otps WHERE email_hash=$1 AND consumed_at IS NULL
      ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE
    `, [emailHash]);
    const request = rows[0];
    const correct = request && request.user_id && request.attempts < 5 && new Date(request.expires_at) > new Date()
      && safeEqual(request.code_hash, digest(`code:${emailHash}:${code}`));
    if (!correct && request) {
      await client.query(`UPDATE password_reset_otps SET attempts=attempts+1, consumed_at=CASE WHEN attempts+1 >= 5 THEN now() ELSE consumed_at END WHERE id=$1`, [request.id]);
    }
    await client.query('COMMIT');
    if (!correct) return res.status(400).json({ error: 'That reset code is invalid or expired. Request a new code to continue.' });
    res.json({ message: 'Code verified. You can now choose a new password.' });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
});

r.post('/password-reset/complete', byIp('reset-complete-ip', 30, 900), byEmail('reset-complete-email', 10, 900), async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const code = String(req.body?.code || '').trim();
  const password = req.body?.password;
  const confirmPassword = req.body?.confirmPassword;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code) || typeof password !== 'string' || password.length < 8 || password.length > 128)
    return res.status(400).json({ error: 'Enter the email, six-digit code and a password of 8 to 128 characters' });
  if (password !== confirmPassword) return res.status(400).json({ error: 'Passwords do not match' });
  const emailHash = digest(`email:${email}`);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(`
      SELECT * FROM password_reset_otps WHERE email_hash=$1 AND consumed_at IS NULL
      ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE
    `, [emailHash]);
    const request = rows[0];
    const correct = request && request.user_id && request.attempts < 5 && new Date(request.expires_at) > new Date()
      && safeEqual(request.code_hash, digest(`code:${emailHash}:${code}`));
    if (!correct) {
      if (request) await client.query(`UPDATE password_reset_otps SET attempts=attempts+1, consumed_at=CASE WHEN attempts+1 >= 5 THEN now() ELSE consumed_at END WHERE id=$1`, [request.id]);
      await client.query('COMMIT');
      return res.status(400).json({ error: 'That reset code is invalid or expired. Request a new code to continue.' });
    }
    const hash = await bcrypt.hash(password, 10);
    await client.query('UPDATE users SET password_hash=$1, token_version=token_version+1, requires_password_setup=false WHERE id=$2', [hash, request.user_id]);
    await client.query('UPDATE password_reset_otps SET consumed_at=now() WHERE email_hash=$1 AND consumed_at IS NULL', [emailHash]);
    await client.query('UPDATE user_password_setup_tokens SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL', [request.user_id]);
    await client.query('COMMIT');
    res.json({ message: 'Password updated. Sign in with your new password.' });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
});

// The first account created becomes the admin.
r.post('/register', byIp('register-ip', 20, 3600), byEmail('register-email', 5, 3600), async (req, res) => {
  const { name, email, password, confirmPassword } = req.body || {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!cleanName || cleanName.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 254
      || typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: 'Name, valid email and a password of 8 to 128 characters are required' });
  }
  if (password !== confirmPassword) return res.status(400).json({ error: 'Passwords do not match' });
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await createAccountWithBootstrapRole({ name: cleanName, email: cleanEmail, passwordHash });
  try { await sendWelcomeEmail(user.email, user.name); }
  catch (error) { console.error('Welcome email delivery failed:', error.message); }
  setSessionCookie(res, sign(user));
  res.status(201).json({ user: publicUser(user) });
});

r.post('/login', byIp('login-ip', 30, 900), byEmail('login-email', 10, 900), async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const { rows } = await q('SELECT * FROM users WHERE email = lower($1)', [email]);
  const user = rows[0];
  if (!user || user.requires_password_setup || !(await bcrypt.compare(password, user.password_hash)))
    return res.status(401).json({ error: 'Email or password is incorrect' });
  if (!user.is_active) return res.status(403).json({ error: 'This account is deactivated' });
  await Promise.all([clearRateLimit('login-email', email), clearRateLimit('login-ip', clientAddress(req))]);
  setSessionCookie(res, sign(user));
  res.json({ user: publicUser(user) });
});

r.post('/password-setup/complete', byIp('setup-ip', 20, 3600), async (req, res) => {
  const { token, password, confirmPassword } = req.body || {};
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{40,50}$/.test(token)
      || typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: 'This setup link is invalid or expired. Ask your administrator to send a new one.' });
  }
  if (password !== confirmPassword) return res.status(400).json({ error: 'Passwords do not match' });
  const tokenHash = sha256(token);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: tokens } = await client.query(
      'SELECT id,user_id FROM user_password_setup_tokens WHERE token_hash=$1 AND consumed_at IS NULL AND expires_at>now() FOR UPDATE',
      [tokenHash],
    );
    const setupToken = tokens[0];
    if (!setupToken) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This setup link is invalid or expired. Ask your administrator to send a new one.' });
    }
    const { rows: users } = await client.query(
      'SELECT id,is_active,requires_password_setup FROM users WHERE id=$1 FOR UPDATE',
      [setupToken.user_id],
    );
    if (!users[0]?.is_active || !users[0]?.requires_password_setup) {
      await client.query('UPDATE user_password_setup_tokens SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL', [setupToken.user_id]);
      await client.query('COMMIT');
      return res.status(400).json({ error: 'This setup link is invalid or expired. Ask your administrator to send a new one.' });
    }
    const hash = await bcrypt.hash(password, 10);
    await client.query(
      'UPDATE users SET password_hash=$1,requires_password_setup=false,token_version=token_version+1 WHERE id=$2',
      [hash, setupToken.user_id],
    );
    await client.query('UPDATE user_password_setup_tokens SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL', [setupToken.user_id]);
    await client.query('COMMIT');
    return res.json({ message: 'Password set. You can now sign in.' });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
});

// Start Google sign-in with one-time state and PKCE. This flow uses identity scopes only;
// Calendar permission is requested separately from Settings.
r.post('/google/start', byIp('google-start-ip', 10, 900), async (req, res) => {
  if (!googleAuthConfigured()) return res.status(503).json({ error: 'Google sign-in is not configured on the server' });
  const state = b64url(crypto.randomBytes(32));
  const verifier = b64url(crypto.randomBytes(48));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const loginHint = String(req.body?.email || '').trim().slice(0, 254);
  await q('DELETE FROM google_signin_states WHERE expires_at < now()');
  await q('INSERT INTO google_signin_states (state_hash,code_verifier,expires_at) VALUES ($1,$2,now()+interval \'10 minutes\')', [sha256(state), verifier]);
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: googleCallbackUri(),
    response_type: 'code',
    scope: 'openid email profile',
    ...(loginHint ? { login_hint: loginHint } : {}),
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString();
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${googleStateCookie}=${encodeURIComponent(state)}; HttpOnly; SameSite=Lax; Path=/api/auth/google/callback; Max-Age=600${secure}`);
  res.json({ url: url.toString() });
});

r.get('/google/callback', async (req, res) => {
  const redirect = (error) => {
    const target = new URL('/login', process.env.CLIENT_ORIGIN || 'http://localhost:5173');
    if (error) target.searchParams.set('google_error', error);
    return res.redirect(target.toString());
  };
  const cookie = (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${googleStateCookie}=`));
  const cookieState = cookie ? decodeURIComponent(cookie.slice(googleStateCookie.length + 1)) : '';
  const state = String(req.query.state || '');
  const clearCookie = `${googleStateCookie}=; HttpOnly; SameSite=Lax; Path=/api/auth/google/callback; Max-Age=0${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
  res.setHeader('Set-Cookie', clearCookie);
  const stateBytes = Buffer.from(state);
  const cookieBytes = Buffer.from(cookieState);
  if (!state || !cookieState || stateBytes.length !== cookieBytes.length || !crypto.timingSafeEqual(stateBytes, cookieBytes) || req.query.error || !req.query.code) return redirect(req.query.error === 'access_denied' ? 'cancelled' : 'failed');

  const { rows: states } = await q('DELETE FROM google_signin_states WHERE state_hash=$1 AND expires_at>now() RETURNING code_verifier', [sha256(state)]);
  if (!states[0]) return redirect('failed');
  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        code: String(req.query.code),
        redirect_uri: googleCallbackUri(),
        grant_type: 'authorization_code',
        code_verifier: states[0].code_verifier,
      }),
    });
    const tokens = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokens.access_token) return redirect('failed');
    const identityResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${tokens.access_token}` } });
    const identity = await identityResponse.json().catch(() => ({}));
    if (!identityResponse.ok || !identity.sub || !identity.email || identity.email_verified !== true) return redirect('unverified');

    const email = identity.email.trim().toLowerCase();
    let { rows } = await q('SELECT * FROM users WHERE google_sub=$1', [identity.sub]);
    let user = rows[0];
    if (!user) {
      ({ rows } = await q('SELECT * FROM users WHERE email=$1', [email]));
      user = rows[0];
      if (user) {
        if (user.google_sub && user.google_sub !== identity.sub) return redirect('account-mismatch');
        ({ rows } = await q('UPDATE users SET google_sub=$1 WHERE id=$2 AND google_sub IS NULL RETURNING *', [identity.sub, user.id]));
        if (rows[0]) user = rows[0];
        else {
          ({ rows } = await q('SELECT * FROM users WHERE id=$1', [user.id]));
          user = rows[0];
          if (user?.google_sub !== identity.sub) return redirect('account-mismatch');
        }
      } else {
        const randomPasswordHash = await bcrypt.hash(crypto.randomBytes(48).toString('base64url'), 10);
        try {
          user = await createAccountWithBootstrapRole({
            name: String(identity.name || email.split('@')[0]).trim().slice(0, 200),
            email,
            passwordHash: randomPasswordHash,
            googleSub: identity.sub,
          });
          try { await sendWelcomeEmail(user.email, user.name); } catch (error) { console.error('Welcome email delivery failed:', error.message); }
        } catch (error) {
          if (error.code !== '23505') throw error;
          ({ rows } = await q('SELECT * FROM users WHERE google_sub=$1 OR email=$2 ORDER BY (google_sub=$1) DESC LIMIT 1', [identity.sub, email]));
          user = rows[0];
        }
      }
    }
    if (!user?.is_active) return redirect('inactive');
    if (user.requires_password_setup) return redirect('setup-required');
    const destination = new URL('/', process.env.CLIENT_ORIGIN || 'http://localhost:5173');
    setSessionCookie(res, sign(user));
    return res.redirect(destination.toString());
  } catch (error) {
    console.error('Google sign-in failed:', error.message);
    return redirect('failed');
  }
});

r.post('/logout', auth, async (req, res) => {
  await q('UPDATE users SET token_version=token_version+1 WHERE id=$1', [req.user.id]);
  clearSessionCookie(res);
  res.status(204).end();
});

r.get('/me', auth, async (req, res) => {
  const { rows } = await q('SELECT * FROM users WHERE id = $1', [req.user.id]);
  res.json(publicUser(rows[0]));
});

export default r;
