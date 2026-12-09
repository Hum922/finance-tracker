import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [step, setStep] = useState('verify');
  const [otpFeedback, setOtpFeedback] = useState('idle');
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const verificationInFlight = useRef(false);

  const otpStatus = code.length === 6 ? 'complete' : code.length ? 'incomplete' : 'idle';

  useEffect(() => {
    if (!sent || resendIn <= 0) return undefined;
    const timer = setTimeout(() => setResendIn((seconds) => Math.max(seconds - 1, 0)), 1000);
    return () => clearTimeout(timer);
  }, [resendIn, sent]);
  const otpStatusText = busy && step === 'verify'
    ? 'Verifying your code...'
    : otpFeedback === 'correct'
      ? 'Code verified. Preparing the next step...'
      : otpFeedback === 'incorrect'
        ? 'Code not accepted. Check it and try again.'
        : otpStatus === 'complete'
          ? 'Code complete. Verification will start automatically.'
          : `${code.length} of 6 digits entered`;

  const requestCode = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api.post('/auth/password-reset/request', { email });
      setSent(true);
      setResendIn(60);
      setMessage(result.message);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const resendCode = async () => {
    if (resendIn > 0 || resending) return;
    setResending(true);
    setError('');
    setMessage('');
    try {
      const result = await api.post('/auth/password-reset/request', { email });
      setCode('');
      setOtpFeedback('idle');
      setPassword('');
      setConfirmPassword('');
      setResendIn(60);
      setMessage(result.message);
    } catch (err) { setError(err.message); }
    finally { setResending(false); }
  };

  const resetPassword = async (event) => {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = await api.post('/auth/password-reset/complete', { email, code, password, confirmPassword });
      setMessage(result.message);
      setComplete(true);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const verifyCode = async (event) => {
    event?.preventDefault();
    if (code.length !== 6 || verificationInFlight.current || resending) return;
    verificationInFlight.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    setOtpFeedback('idle');
    try {
      const result = await api.post('/auth/password-reset/verify', { email, code });
      setMessage(result.message);
      setOtpFeedback('correct');
      await new Promise((resolve) => setTimeout(resolve, 1000));
      setStep('password');
    } catch (err) { setOtpFeedback('incorrect'); setError(err.message); }
    finally { verificationInFlight.current = false; setBusy(false); }
  };

  useEffect(() => {
    if (sent && step === 'verify' && code.length === 6 && !busy && !resending && otpFeedback !== 'incorrect') {
      verifyCode();
    }
  }, [code, sent, step, busy, resending, otpFeedback]);

  const useDifferentAccount = () => {
    setSent(false);
    setStep('verify');
    setOtpFeedback('idle');
    setEmail('');
    setCode('');
    setPassword('');
    setConfirmPassword('');
    setResendIn(0);
    setMessage('');
    setError('');
  };

  return (
    <div className={`login reset-page${sent && step === 'verify' && !complete ? ' reset-page-verification' : sent && step === 'password' && !complete ? ' reset-page-new-password' : ''}`}>
      <section className={`panel reset-panel reset-card${sent && step === 'verify' && !complete ? ' reset-card-verification' : sent && step === 'password' && !complete ? ' reset-card-new-password' : ''}`}>
        {(!sent || complete) && <div className="reset-brand">
          <span className="brand-mark">E</span>
          <span>Elyon 360</span>
          <span className="reset-brand-label">ACCOUNT RECOVERY</span>
        </div>}

        {complete ? (
          <div className="reset-complete">
            <span className="reset-complete-mark" aria-hidden="true">✓</span>
            <p className="reset-eyebrow">PASSWORD UPDATED</p>
            <h1>You’re all set</h1>
            <p className="reset-copy">Your password has been changed. Sign in with your new password to continue.</p>
            <Link className="reset-primary reset-primary-link" to="/login">Return to sign in</Link>
          </div>
        ) : !sent ? (
          <>
            <div className="reset-intro">
              <p className="reset-eyebrow">SECURE ACCOUNT RECOVERY</p>
              <h1>Reset your password</h1>
              <p className="reset-copy">Enter the email address on your account. If it matches an active account, we’ll send a six-digit code.</p>
            </div>
            <form className="reset-form" onSubmit={requestCode}>
              <label>Email address
                <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
              </label>
              {error && <p className="reset-banner reset-banner-error" role="alert">{error}</p>}
              <button className="reset-primary" disabled={busy}>
                {busy && <span className="reset-spinner" aria-hidden="true" />}
                {busy ? 'Sending code...' : 'Email me a code'}
              </button>
            </form>
          </>
        ) : step === 'verify' ? (
          <form className="reset-form reset-verification-form" onSubmit={(event) => event.preventDefault()}>
            <div className="reset-verify-heading">
              <span className="reset-shield" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path d="M12 3 19 6v5c0 4.6-2.9 8.2-7 10-4.1-1.8-7-5.4-7-10V6l7-3Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </span>
              <h1>Verify your code</h1>
              <p>Enter the 6-digit code sent to your registered email. It expires in 10 minutes.</p>
            </div>

            <div className="reset-otp-group">
              <span id="reset-code-label" className="reset-otp-label">6-digit verification code</span>
              <div className={`reset-otp-slots${busy ? ' is-verifying' : ''}${otpFeedback === 'correct' ? ' is-correct' : ''}${otpFeedback === 'incorrect' ? ' is-incorrect' : ''}`} role="group" aria-labelledby="reset-code-label">
                {Array.from({ length: 6 }, (_, index) => (
                  <span key={index} className={'reset-otp-slot' + (index < code.length ? ' has-value' : '')}>{code[index] || ''}</span>
                ))}
                <input
                  className="reset-otp-input-overlay"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={code}
                  disabled={busy}
                  onChange={(event) => { setCode(event.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); setOtpFeedback('idle'); }}
                  aria-label="Enter your six-digit verification code"
                  aria-describedby="reset-code-status"
                  aria-invalid={Boolean(error)}
                  autoFocus
                  required
                />
              </div>
              <span id="reset-code-status" className="reset-otp-status" role="status" aria-live="polite">{otpStatusText}</span>
            </div>

            {message && <p className="reset-banner reset-banner-success" role="status">{message}</p>}

            {error && <p className="reset-banner reset-banner-error" role="alert">{error}</p>}

            <div className="reset-resend-row">
              {resendIn > 0 ? (
                <p>Resend code in {resendIn}s</p>
              ) : (
                <button type="button" className="reset-text-button" onClick={resendCode} disabled={resending || busy}>
                  {resending ? 'Sending code...' : 'Resend code'}
                </button>
              )}
            </div>
            <button type="button" className="reset-account-button" onClick={useDifferentAccount} disabled={resending || busy}>Use a different account</button>
          </form>
        ) : (
          <form className="reset-form reset-new-password-form" onSubmit={resetPassword}>
            <div className="reset-verify-heading reset-password-heading">
              <span className="reset-shield" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path d="M12 3 19 6v5c0 4.6-2.9 8.2-7 10-4.1-1.8-7-5.4-7-10V6l7-3Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </span>
              <span className="reset-password-eyebrow">CODE VERIFIED</span>
              <h1>Create a new password</h1>
              <p>Your email code is verified. Choose a strong password for your account.</p>
            </div>
            <div className="reset-password-fields">
              <label>New password
                <input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required autoFocus />
              </label>
              <label>Confirm new password
                <input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
              </label>
              {error && <p className="reset-banner reset-banner-error" role="alert">{error}</p>}
              <button className="reset-primary" disabled={busy}>
                {busy && <span className="reset-spinner" aria-hidden="true" />}
                {busy ? 'Updating password...' : 'Set new password'}
              </button>
            </div>
          </form>
        )}

        {!complete && <div className="reset-footer"><Link className="auth-link" to="/login">Back to sign in</Link></div>}
      </section>
    </div>
  );
}
