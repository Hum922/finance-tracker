import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { q } from '../db.js';

const r = Router();

r.get('/reminders', async (req, res) => {
  await q('INSERT INTO user_reminder_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [req.user.id]);
  const { rows } = await q("SELECT to_char(reminder_time,'HH24:MI') AS reminder_time,time_zone FROM user_reminder_settings WHERE user_id=$1", [req.user.id]);
  res.json({ reminderTime: rows[0]?.reminder_time || '09:00', timeZone: rows[0]?.time_zone || 'Africa/Nairobi' });
});

r.put('/reminders', async (req, res) => {
  const reminderTime = String(req.body?.reminderTime || '');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime)) {
    return res.status(400).json({ error: 'Choose a valid reminder time.' });
  }
  await q(`INSERT INTO user_reminder_settings (user_id,reminder_time)
           VALUES ($1,$2::time)
           ON CONFLICT (user_id) DO UPDATE SET reminder_time=EXCLUDED.reminder_time,updated_at=now()`, [req.user.id, reminderTime]);
  res.json({ reminderTime, timeZone: 'Africa/Nairobi' });
});

r.put('/profile', async (req, res) => {
  const { name, currency } = req.body;
  const { rows } = await q(
    `UPDATE users SET name = COALESCE($2, name), currency = COALESCE($3, currency)
     WHERE id = $1 RETURNING id, name, email, role, currency`,
    [req.user.id, name || null, currency || null]
  );
  res.json(rows[0]);
});

r.put('/password', async (req, res) => {
  const { current, next, confirm } = req.body;
  if (typeof next !== 'string' || next.length < 8 || next.length > 128) return res.status(400).json({ error: 'New password must be 8 to 128 characters' });
  if (next !== confirm) return res.status(400).json({ error: 'Passwords do not match' });
  const { rows } = await q('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!(await bcrypt.compare(current || '', rows[0].password_hash)))
    return res.status(400).json({ error: 'Current password is incorrect' });
  await q('UPDATE users SET password_hash = $2 WHERE id = $1', [req.user.id, await bcrypt.hash(next, 10)]);
  res.json({ ok: true });
});

export default r;
