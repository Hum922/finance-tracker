import { Router } from 'express';
import { q } from './db.js';
import { removeChangedReminder, syncChangedReminder } from './googleCalendar.js';

const syncReminderSafely = async (operation, userId, table, record) => {
  try { await operation(userId, table, record); }
  catch (error) { console.error('Calendar reminder sync failed:', error.message); }
};

/** Builds list/create/update/delete routes for a table owned by the signed-in user. */
export function crud(table, fields, orderBy = 'id DESC') {
  const r = Router();
  const nullableDates = new Set(['due_date', 'target_date']);

  const validReminderTime = (body) => body.reminder_time === undefined
    || /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(String(body.reminder_time));

  r.get('/', async (req, res) => {
    const params = [req.user.id];
    let where = 'user_id = $1';
    for (const f of fields) {
      if (req.query[f] !== undefined) {
        params.push(req.query[f]);
        where += ` AND ${f} = $${params.length}`;
      }
    }
    const { rows } = await q(`SELECT * FROM ${table} WHERE ${where} ORDER BY ${orderBy}`, params);
    res.json(rows);
  });

  r.post('/', async (req, res) => {
    if (!validReminderTime(req.body)) return res.status(400).json({ error: 'Choose a valid reminder time.' });
    const cols = fields.filter((f) => req.body[f] !== undefined && req.body[f] !== '');
    const vals = cols.map((c) => req.body[c] === '' && nullableDates.has(c) ? null : req.body[c]);
    const { rows } = await q(
      `INSERT INTO ${table} (user_id, ${cols.join(',')})
       VALUES ($1, ${cols.map((_, i) => `$${i + 2}`).join(',')}) RETURNING *`,
      [req.user.id, ...vals]
    );
    await syncReminderSafely(syncChangedReminder, req.user.id, table, rows[0]);
    res.status(201).json(rows[0]);
  });

  r.put('/:id', async (req, res) => {
    if (!validReminderTime(req.body)) return res.status(400).json({ error: 'Choose a valid reminder time.' });
    const cols = fields.filter((f) => req.body[f] !== undefined && (req.body[f] !== '' || nullableDates.has(f)));
    if (!cols.length) return res.status(400).json({ error: 'Nothing to update' });
    const sets = cols.map((c, i) => `${c} = $${i + 3}`).join(', ');
    const { rows } = await q(
      `UPDATE ${table} SET ${sets} WHERE id = $1 AND user_id = $2 RETURNING *`,
      [req.params.id, req.user.id, ...cols.map((c) => req.body[c] === '' && nullableDates.has(c) ? null : req.body[c])]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Not found' });
    await syncReminderSafely(syncChangedReminder, req.user.id, table, rows[0]);
    res.json(rows[0]);
  });

  r.delete('/:id', async (req, res) => {
    await q(`DELETE FROM ${table} WHERE id = $1 AND user_id = $2`, [req.params.id, req.user.id]);
    await syncReminderSafely(removeChangedReminder, req.user.id, table, req.params.id);
    res.status(204).end();
  });

  return r;
}
