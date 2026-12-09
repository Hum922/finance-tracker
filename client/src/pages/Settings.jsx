import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

const CURRENCIES = ['KES', 'USD', 'EUR', 'GBP', 'UGX', 'TZS', 'NGN', 'ZAR', 'INR', 'JPY', 'CAD', 'AUD'];

export default function Settings() {
  const { user, setUser } = useAuth();
  const [profile, setProfile] = useState({ name: user.name, currency: user.currency });
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [modal, setModal] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reminderTime, setReminderTime] = useState('09:00');
  const [reminderTimeLoading, setReminderTimeLoading] = useState(true);
  const [reminderTimeSaving, setReminderTimeSaving] = useState(false);
  const [calendar, setCalendar] = useState({ configured: false, connected: false, loading: true, busy: false });
  const [notificationPermission, setNotificationPermission] = useState(() => typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported');

  useEffect(() => {
    api.get('/calendar/status')
      .then((status) => setCalendar((current) => ({ ...current, ...status, loading: false })))
      .catch(() => setCalendar((current) => ({ ...current, loading: false })));
    api.get('/settings/reminders')
      .then(({ reminderTime: savedTime }) => setReminderTime(savedTime || '09:00'))
      .catch(() => {})
      .finally(() => setReminderTimeLoading(false));
    const result = new URLSearchParams(window.location.search).get('calendar');
    if (result) {
      const notices = {
        connected: 'Google Calendar connected. Saved loan and savings dates will sync automatically.',
        'email-mismatch': `Connect Google using your Elyon account email (${user.email}) to keep reminders linked to your account.`,
        'sync-error': 'Google Calendar connected, but some reminders could not sync. Use Sync reminders to retry.',
        cancelled: 'Google Calendar connection was cancelled.',
        'state-error': 'Could not verify the Google connection. Please start again.',
        error: 'Google Calendar could not be connected. Check the OAuth configuration and try again.',
      };
      setNotice(notices[result] || 'Google Calendar connection status updated.');
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
    }
  }, []);

  const saveReminderTime = async (event) => {
    event.preventDefault();
    setReminderTimeSaving(true);
    setError('');
    try {
      const result = await api.put('/settings/reminders', { reminderTime });
      setReminderTime(result.reminderTime);
      window.dispatchEvent(new CustomEvent('elyon-reminder-time-changed', { detail: result.reminderTime }));
      setNotice('Default reminder time saved. It will prefill the time on new loan and savings entries.');
    } catch (err) { setError(err.message); }
    finally { setReminderTimeSaving(false); }
  };

  const openModal = (type) => {
    setError('');
    setNotice('');
    if (type === 'profile') setProfile({ name: user.name, currency: user.currency });
    if (type === 'password') setPw({ current: '', next: '', confirm: '' });
    setModal(type);
  };

  const closeModal = () => {
    setModal(null);
    setError('');
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setError('');
    try {
      setUser({ ...user, ...(await api.put('/settings/profile', profile)) });
      setNotice('Profile saved.');
      closeModal();
    } catch (err) { setError(err.message); }
  };

  const savePassword = async (event) => {
    event.preventDefault();
    setError('');
    if (pw.next !== pw.confirm) { setError('Passwords do not match.'); return; }
    try {
      await api.put('/settings/password', pw);
      setPw({ current: '', next: '', confirm: '' });
      setNotice('Password changed.');
      closeModal();
    } catch (err) { setError(err.message); }
  };

  const connectCalendar = async () => {
    setCalendar((current) => ({ ...current, busy: true }));
    setError('');
    try {
      const { url } = await api.post('/calendar/google/connect', {});
      window.location.assign(url);
    } catch (err) {
      setError(err.message);
      setCalendar((current) => ({ ...current, busy: false }));
    }
  };

  const syncCalendar = async () => {
    setCalendar((current) => ({ ...current, busy: true }));
    setError('');
    try {
      const result = await api.post('/calendar/sync', {});
      setNotice(`${result.synced} calendar reminder${result.synced === 1 ? '' : 's'} synced${result.failed ? `; ${result.failed} need a retry` : ''}.`);
    } catch (err) { setError(err.message); }
    finally { setCalendar((current) => ({ ...current, busy: false })); }
  };

  const disconnectCalendar = async () => {
    if (!window.confirm('Disconnect Google Calendar and remove Elyon 360 reminders from it?')) return;
    setCalendar((current) => ({ ...current, busy: true }));
    setError('');
    try {
      const result = await api.del('/calendar/google');
      setCalendar((current) => ({ ...current, connected: false, busy: false }));
      setNotice(result.eventsRemoved
        ? 'Google Calendar disconnected and Elyon 360 reminders removed.'
        : 'Google Calendar disconnected. Some old reminders could not be removed because Calendar was unavailable.');
    } catch (err) {
      setError(err.message);
      setCalendar((current) => ({ ...current, busy: false }));
    }
  };

  const enableDesktopNotifications = async () => {
    if (!('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    setNotice(permission === 'granted'
      ? 'Desktop reminders enabled. Elyon 360 will notify you at 9:00 a.m. Nairobi time while the app is open.'
      : 'Desktop notifications were not enabled. You can change this in your browser site settings.');
  };

  return (
    <>
      <h1>Settings</h1>
      {notice && <p className="ok settings-notice" role="status">{notice}</p>}
      {error && !modal && <p className="error settings-notice" role="alert">{error}</p>}
      <section className="settings-options" aria-label="Account settings">
        <article className="panel settings-option">
          <div>
            <h2>Profile</h2>
            <p className="muted">{user.name} &middot; {user.email}</p>
            <p className="settings-detail">Currency: {user.currency}</p>
          </div>
          <button type="button" onClick={() => openModal('profile')}>Edit profile</button>
        </article>
        <article className="panel settings-option">
          <div>
            <h2>Password</h2>
            <p className="muted">Update the password used to sign in.</p>
          </div>
          <button type="button" onClick={() => openModal('password')}>Change password</button>
        </article>
        <article className="panel settings-option reminder-settings-option">
          <div>
            <h2>Reminders</h2>
            <p className="muted">Set the default reminder time for new entries. Each loan or savings form can override it; desktop and Google Calendar reminders use that entry’s chosen time.</p>
            <form className="reminder-time-form" onSubmit={saveReminderTime}>
              <label htmlFor="reminder-time">Send reminders at (Nairobi time)</label>
              <div className="reminder-time-controls">
                <input id="reminder-time" type="time" value={reminderTime} onChange={(event) => setReminderTime(event.target.value)} disabled={reminderTimeLoading || reminderTimeSaving} required />
                <button type="submit" disabled={reminderTimeLoading || reminderTimeSaving}>{reminderTimeSaving ? 'Saving...' : 'Save time'}</button>
              </div>
            </form>
            <p className="settings-detail">Google Calendar: {calendar.loading ? 'Checking connection...' : calendar.connected ? `Connected as ${calendar.googleEmail}` : calendar.googleEmail ? `Reconnect using ${user.email} (currently linked to ${calendar.googleEmail})` : calendar.configured ? 'Not connected' : 'Server setup required'}</p>
            <p className="settings-detail">Desktop notifications: {notificationPermission === 'granted' ? 'Enabled' : notificationPermission === 'unsupported' ? 'Not supported in this browser' : notificationPermission === 'denied' ? 'Blocked in browser settings' : 'Not enabled'}</p>
          </div>
          <div className="reminder-settings-actions">
            {calendar.configured && !calendar.connected && <button type="button" onClick={connectCalendar} disabled={calendar.loading || calendar.busy}>{calendar.busy ? 'Connecting...' : calendar.googleEmail ? 'Reconnect Google Calendar' : 'Connect Google Calendar'}</button>}
            {calendar.connected && <>
              <button type="button" onClick={syncCalendar} disabled={calendar.busy}>{calendar.busy ? 'Syncing...' : 'Sync reminders'}</button>
              <button type="button" onClick={disconnectCalendar} disabled={calendar.busy}>Disconnect</button>
            </>}
            {notificationPermission === 'default' && <button type="button" onClick={enableDesktopNotifications}>Enable notifications</button>}
          </div>
        </article>
      </section>

      {modal && (
        <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }} onKeyDown={(event) => { if (event.key === 'Escape') closeModal(); }}>
          <form className="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title" onSubmit={modal === 'profile' ? saveProfile : savePassword}>
            <div className="settings-modal-heading">
              <h2 id="settings-modal-title">{modal === 'profile' ? 'Edit profile' : 'Change password'}</h2>
              <button type="button" className="modal-close" aria-label="Close dialog" onClick={closeModal}>×</button>
            </div>
            {modal === 'profile' ? (
              <>
                <label>Name<input autoFocus value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} required /></label>
                <label>Email<input type="email" value={user.email} disabled /></label>
                <label>Currency
                  <select value={profile.currency} onChange={(event) => setProfile({ ...profile, currency: event.target.value })}>
                    {CURRENCIES.map((currency) => <option key={currency}>{currency}</option>)}
                  </select>
                </label>
              </>
            ) : (
              <>
                <label>Current password<input autoFocus type="password" autoComplete="current-password" value={pw.current} onChange={(event) => setPw({ ...pw, current: event.target.value })} required /></label>
                <label>New password (8+ characters)<input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={pw.next} onChange={(event) => setPw({ ...pw, next: event.target.value })} required /></label>
                <label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={pw.confirm} onChange={(event) => setPw({ ...pw, confirm: event.target.value })} required /></label>
              </>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button type="button" onClick={closeModal}>Cancel</button>
              <button className="primary">{modal === 'profile' ? 'Save profile' : 'Change password'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
