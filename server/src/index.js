import express from 'express';
import cors from 'cors';
import './db.js';
import { auth, adminOnly } from './auth.js';
import { crud } from './crud.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import settingsRoutes from './routes/settings.js';
import dashboardRoutes from './routes/dashboard.js';
import calendarRoutes from './routes/calendar.js';
import { enforceSameOrigin } from './security.js';
import { validateRuntimeConfig } from './config.js';

validateRuntimeConfig();

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173', credentials: true }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use(enforceSameOrigin);
app.use(express.json({ limit: '32kb' }));

app.use('/api/auth', authRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/dashboard', auth, dashboardRoutes);
app.use('/api/settings', auth, settingsRoutes);
app.use('/api/users', auth, adminOnly, userRoutes);

app.use('/api/transactions', auth, crud('transactions', ['type', 'category', 'amount', 'description', 'date'], 'date DESC, id DESC'));
app.use('/api/investments', auth, crud('investments', ['name', 'type', 'amount_invested', 'current_value', 'start_date', 'notes'], 'current_value DESC'));
app.use('/api/savings', auth, crud('savings', ['name', 'current_amount', 'target_amount', 'interest_rate', 'target_date']));
app.use('/api/loans', auth, crud('loans', ['name', 'lender', 'principal', 'balance', 'interest_rate', 'monthly_payment', 'due_date']));

app.use((err, _req, res, _next) => {
  const status = err.status || (String(err.code || '').startsWith('23') ? 400 : 500);
  const message = err.code === '23505' ? 'That value already exists' : status === 500 ? 'Something went wrong on the server' : err.message;
  if (status === 500) console.error(err);
  res.status(status).json({ error: message });
});

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`API running on http://localhost:${port}`));
