import { Router } from 'express';
import { auth } from '../auth.js';
import {
  createGoogleAuthorization,
  consumeGoogleOAuthState,
  discardGoogleOAuthState,
  disconnectGoogleCalendar,
  exchangeGoogleAuthorizationCode,
  getVerifiedGoogleAccount,
  getGoogleCalendarStatus,
  revokeGoogleAuthorization,
  saveGoogleCalendarConnection,
  syncUserReminders,
} from '../googleCalendar.js';

const r = Router();
const stateCookie = 'elyon_google_oauth_state';
const secureCookie = process.env.NODE_ENV === 'production';
const cookieSettings = `${secureCookie ? 'SameSite=None; Secure' : 'SameSite=Lax'}; HttpOnly; Path=/api/calendar/google/callback`;
const clientPage = (status) => {
  const destination = new URL('/settings', process.env.CLIENT_ORIGIN || 'http://localhost:5173');
  destination.searchParams.set('calendar', status);
  return destination.toString();
};
const cookieValue = (req, name) => {
  const pair = (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return pair ? decodeURIComponent(pair.slice(name.length + 1)) : '';
};

r.get('/status', auth, async (req, res) => {
  res.json(await getGoogleCalendarStatus(req.user.id));
});

r.post('/google/connect', auth, async (req, res) => {
  const { state, url } = await createGoogleAuthorization(req.user.id);
  res.setHeader('Set-Cookie', `${stateCookie}=${encodeURIComponent(state)}; ${cookieSettings}; Max-Age=600`);
  res.json({ url });
});

r.get('/google/callback', async (req, res) => {
  const state = String(req.query.state || '');
  const cookieState = cookieValue(req, stateCookie);
  res.setHeader('Set-Cookie', `${stateCookie}=; ${cookieSettings}; Max-Age=0`);
  const authorization = await consumeGoogleOAuthState(state, cookieState);
  if (!authorization) return res.redirect(clientPage('state-error'));
  if (req.query.error || !req.query.code) {
    await discardGoogleOAuthState(state);
    return res.redirect(clientPage(req.query.error === 'access_denied' ? 'cancelled' : 'error'));
  }
  let tokens;
  try {
    tokens = await exchangeGoogleAuthorizationCode(String(req.query.code), authorization.code_verifier);
    const googleAccount = await getVerifiedGoogleAccount(tokens.access_token);
    await saveGoogleCalendarConnection(authorization.user_id, tokens.refresh_token, googleAccount);
    const sync = await syncUserReminders(authorization.user_id);
    return res.redirect(clientPage(sync.failed ? 'sync-error' : 'connected'));
  } catch (error) {
    console.error('Google Calendar connection failed:', error.message);
    if (error.code === 'GOOGLE_EMAIL_MISMATCH') {
      await revokeGoogleAuthorization(tokens?.access_token);
      return res.redirect(clientPage('email-mismatch'));
    }
    return res.redirect(clientPage('error'));
  }
});

r.post('/sync', auth, async (req, res) => {
  const result = await syncUserReminders(req.user.id);
  if (!result.connected) return res.status(409).json({ error: 'Connect Google Calendar before syncing reminders' });
  res.json(result);
});

r.delete('/google', auth, async (req, res) => {
  const result = await disconnectGoogleCalendar(req.user.id);
  res.json({ connected: false, eventsRemoved: result.eventsRemoved });
});

export default r;
