import { useState } from 'react';
import ResourcePage from '../components/ResourcePage.jsx';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';

function UserActionIcon({ name }) {
  const paths = {
    reset: <><rect x="3" y="11" width="18" height="10" rx="2" /><path d="M7 11V7a5 5 0 0 1 9.6-2M12 16v1" /><path d="M20 3v5h-5" /><path d="M20 8a7 7 0 0 0-12-4" /></>,
    invite: <><path d="M22 2 11 13" /><path d="m22 2-7 20-4-9-9-4Z" /></>,
    deactivate: <><circle cx="10" cy="8" r="4" /><path d="M3 21v-2a7 7 0 0 1 11.5-5.4" /><circle cx="18" cy="18" r="4" /><path d="m16.5 16.5 3 3m0-3-3 3" /></>,
    activate: <><circle cx="10" cy="8" r="4" /><path d="M3 21v-2a7 7 0 0 1 11.5-5.4" /><circle cx="18" cy="18" r="4" /><path d="m16.5 18 1 1 2-2" /></>,
  };
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

export default function Users() {
  const { user } = useAuth();
  const [resetUser, setResetUser] = useState(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const closeReset = () => {
    setResetUser(null);
    setPassword('');
    setConfirmPassword('');
    setResetError('');
  };

  const submitReset = async (event) => {
    event.preventDefault();
    setResetError('');
    if (password.length < 8 || password.length > 128) { setResetError('Password must be 8 to 128 characters.'); return; }
    if (password !== confirmPassword) { setResetError('Passwords do not match.'); return; }
    setResetBusy(true);
    try {
      await api.post(`/users/${resetUser.id}/reset-password`, { password, confirmPassword });
      setNotice(`Password reset for ${resetUser.name}. They will need to sign in again.`);
      closeReset();
    } catch (error) { setResetError(error.message); }
    finally { setResetBusy(false); }
  };

  const setActive = async (row, reload, setError) => {
    const action = row.is_active ? 'deactivate' : 'activate';
    if (row.is_active && !window.confirm(`Deactivate ${row.name}? They will be signed out and will not be able to sign in.`)) return;
    setError('');
    setNotice('');
    try {
      await api.post(`/users/${row.id}/${action}`, {});
      reload();
    } catch (error) { setError(error.message); }
  };

  const resendSetup = async (row, setError) => {
    setError('');
    setNotice('');
    try {
      await api.post(`/users/${row.id}/send-setup-link`, {});
      setNotice(`A new password setup link was sent to ${row.email}.`);
    } catch (error) { setError(error.message); }
  };

  return (
    <>
      {notice && <p className="ok settings-notice" role="status">{notice}</p>}
      <ResourcePage
        title="User Management"
        endpoint="/users"
        addLabel="Add user"
        defaults={{ role: 'user' }}
        allowDelete={false}
        onCreated={({ user: created, setupEmailSent }) => setNotice(setupEmailSent
          ? `Account created for ${created.email}. Password setup instructions were emailed.`
          : `Account created for ${created.email}, but the setup email could not be sent. Use the send-link icon to retry.`)}
        rowActions={(row, { reload, setError }) => (
          <span className="user-row-actions">
            {row.requires_password_setup ? (
              <button type="button" className="user-icon-action is-success" title={row.is_active ? `Send a password setup link to ${row.email}` : 'Reactivate this account before sending a setup link'} aria-label={row.is_active ? `Send a password setup link to ${row.email}` : 'Reactivate this account before sending a setup link'} disabled={!row.is_active} onClick={() => resendSetup(row, setError)}><UserActionIcon name="invite" /></button>
            ) : (
              <button type="button" className="user-icon-action" title={row.id === user.id ? 'Change your password in Settings' : `Reset password for ${row.name}`} aria-label={row.id === user.id ? 'Change your password in Settings' : `Reset password for ${row.name}`} disabled={row.id === user.id} onClick={() => { setResetUser(row); setResetError(''); setNotice(''); }}><UserActionIcon name="reset" /></button>
            )}
            <button type="button" className={`user-icon-action${row.is_active ? ' is-danger' : ' is-success'}`} title={row.id === user.id ? 'You cannot deactivate your own account' : row.is_active ? `Deactivate ${row.name}` : `Reactivate ${row.name}`} aria-label={row.id === user.id ? 'You cannot deactivate your own account' : row.is_active ? `Deactivate ${row.name}` : `Reactivate ${row.name}`} disabled={row.id === user.id} onClick={() => setActive(row, reload, setError)}><UserActionIcon name={row.is_active ? 'deactivate' : 'activate'} /></button>
          </span>
        )}
        fields={[
          { name: 'name', label: 'Full name', required: true },
          { name: 'email', label: 'Email', type: 'email', required: true, show: (form) => !form.id || !form.requires_password_setup },
          { name: 'role', label: 'Role', type: 'select', options: [['user', 'User'], ['admin', 'Admin']] },
        ]}
        columns={[
          { key: 'name', label: 'Name', render: (r) => `${r.name}${r.id === user.id ? ' (you)' : ''}` },
          { key: 'email', label: 'Email' },
          { key: 'role', label: 'Role' },
          { key: 'is_active', label: 'Status', render: (r) => (r.is_active ? 'Active' : 'Deactivated') },
          { key: 'requires_password_setup', label: 'Password setup', render: (r) => (r.requires_password_setup ? 'Pending' : 'Complete') },
          { key: 'created_at', label: 'Joined', render: (r) => new Date(r.created_at).toLocaleDateString() },
        ]}
      />
      {resetUser && (
        <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !resetBusy) closeReset(); }}>
          <form className="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="reset-user-password-title" onSubmit={submitReset}>
            <div className="modal-heading">
              <h2 id="reset-user-password-title">Reset {resetUser.name}’s password</h2>
              <button type="button" className="modal-close" aria-label="Close dialog" disabled={resetBusy} onClick={closeReset}>×</button>
            </div>
            <label>New password<input autoFocus type="password" autoComplete="new-password" minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            <label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label>
            {resetError && <p className="error" role="alert">{resetError}</p>}
            <div className="modal-actions">
              <button type="button" disabled={resetBusy} onClick={closeReset}>Cancel</button>
              <button type="submit" className="primary" disabled={resetBusy}>{resetBusy ? 'Resetting…' : 'Reset password'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
