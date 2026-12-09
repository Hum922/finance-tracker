import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';

export default function SetPassword() {
  const [token, setToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (token) window.history.replaceState(null, '', `${window.location.pathname}`);
  }, [token]);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (password.length < 8 || password.length > 128) { setError('Password must be 8 to 128 characters.'); return; }
    if (password !== confirmPassword) { setError('Passwords do not match.'); return; }
    setLoading(true);
    try {
      await api.post('/auth/password-setup/complete', { token, password, confirmPassword });
      setToken('');
      setPassword('');
      setConfirmPassword('');
      setComplete(true);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="login">
      <section className="panel">
        <h1>Elyon 360</h1>
        {complete ? (
          <>
            <h2>Password set</h2>
            <p className="muted">Your account is ready. Sign in with your new password.</p>
            <Link className="primary setup-login-link" to="/login">Go to sign in</Link>
          </>
        ) : !token ? (
          <>
            <h2>Setup link unavailable</h2>
            <p className="muted">This link is missing, expired, or already used. Ask your administrator to send you a new setup link.</p>
            <Link className="auth-link" to="/login">Back to sign in</Link>
          </>
        ) : (
          <form className="setup-password-form" onSubmit={submit}>
            <h2>Set up your password</h2>
            <p className="muted">Choose a password of 8 to 128 characters for your Elyon 360 account.</p>
            <label>New password<input autoFocus type="password" autoComplete="new-password" minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            <label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="primary" type="submit" disabled={loading}>{loading ? 'Setting password…' : 'Set password'}</button>
          </form>
        )}
      </section>
    </div>
  );
}
