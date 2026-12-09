import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';

export default function Login() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [googleBusy, setGoogleBusy] = useState(false);

  useEffect(() => {
    const paramsFromQuery = new URLSearchParams(window.location.search);
    const googleError = paramsFromQuery.get('google_error');
    if (googleError) {
      const messages = {
        cancelled: 'Google sign-in was cancelled.',
        unverified: 'Google could not confirm a verified email address.',
        'account-mismatch': 'This Elyon account is already linked to a different Google account. Sign in with your password or contact your administrator.',
        inactive: 'This account is deactivated. Contact your administrator.',
        'setup-required': 'Finish password setup using the link sent to your email.',
        failed: 'Google sign-in could not be completed. Please try again.',
      };
      setError(messages[googleError] || messages.failed);
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (mode === 'register' && f.password !== f.confirmPassword) { setError('Passwords do not match.'); return; }
    try {
      if (mode === 'login') await login(f.email, f.password);
      else await register(f.name, f.email, f.password, f.confirmPassword);
    } catch (err) { setError(err.message); }
  };

  const signInWithGoogle = async () => {
    setError('');
    setGoogleBusy(true);
    try {
      const { url } = await api.post('/auth/google/start', { email: f.email });
      window.location.assign(url);
    } catch (err) { setError(err.message); setGoogleBusy(false); }
  };

  return (
    <div className="login">
      <form className="panel" onSubmit={submit}>
        <h1>Elyon 360</h1>
        <p className="muted">Everything your business needs, in one place.</p>
        <p className="muted">{mode === 'login' ? 'Sign in to see where your money stands.' : 'Create an account. The first account becomes the admin.'}</p>
        {mode === 'register' && (
          <label>Full name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
        )}
        <label>Email<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></label>
        <label>Password<input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'register' ? 8 : undefined} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></label>
        {mode === 'register' && <label>Confirm password<input type="password" autoComplete="new-password" minLength={8} value={f.confirmPassword} onChange={(e) => setF({ ...f, confirmPassword: e.target.value })} required /></label>}
        {error && <p className="error">{error}</p>}
        <button className="primary">{mode === 'login' ? 'Sign in' : 'Create account'}</button>
        <div className="google-auth-divider"><span>or continue with</span></div>
        <button type="button" className="google-auth-button" onClick={signInWithGoogle} disabled={googleBusy}>
          <svg aria-hidden="true" viewBox="0 0 48 48" width="20" height="20"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.73 7.18l7.64 5.93c4.46-4.12 7.13-10.2 7.13-17.58Z"/><path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.87l-7.64-5.93c-2.12 1.42-4.84 2.26-8.27 2.26-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>
          {googleBusy ? 'Connecting to Google…' : 'Continue with Google'}
        </button>
        {mode === 'login' && <Link className="auth-link" to="/forgot-password">Forgot your password?</Link>}
        <button type="button" className="link" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'Need an account? Register' : 'Have an account? Sign in'}
        </button>
      </form>
    </div>
  );
}
