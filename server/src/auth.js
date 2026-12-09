import jwt from 'jsonwebtoken';
import { q } from './db.js';
import { readSessionCookie } from './security.js';

export const sign = (user) =>
  jwt.sign({ id: user.id, role: user.role, tv: user.token_version || 0 }, process.env.JWT_SECRET, { expiresIn: '12h', algorithm: 'HS256' });

export async function auth(req, res, next) {
  const token = readSessionCookie(req);
  try {
    const { id, tv = 0 } = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    const { rows } = await q('SELECT id, role, is_active, token_version, requires_password_setup FROM users WHERE id=$1', [id]);
    if (!rows[0] || !rows[0].is_active) return res.status(401).json({ error: 'Account unavailable' });
    if (rows[0].requires_password_setup) return res.status(403).json({ error: 'Finish password setup using the link sent to your email' });
    if (rows[0].token_version !== tv) return res.status(401).json({ error: 'Please sign in again' });
    req.user = rows[0];
    next();
  } catch {
    res.status(401).json({ error: 'Please sign in again' });
  }
}

export function adminOnly(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admins only' });
  next();
}
