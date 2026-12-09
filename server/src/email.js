import nodemailer from 'nodemailer';

const configured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD && process.env.SMTP_FROM);
const createTransport = () => nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === 'true',
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
});
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

export async function sendPasswordResetEmail(email, code) {
  if (!configured()) throw new Error('Password reset email is not configured');
  const safeCode = String(code).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
  const transport = createTransport();
  await transport.sendMail({
    from: process.env.SMTP_FROM,
    to: email,
    subject: 'Your Elyon 360 password reset code',
    text: `Reset your Elyon 360 password

Use this code to continue: ${code}

This code expires in 10 minutes. If you did not request a password reset, ignore this email. Your password will not change unless the code is used.`,
    html: `
      <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">Your Elyon 360 password reset code expires in 10 minutes.</div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f1f6f3;margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;color:#183d35">
        <tr>
          <td align="center" style="padding:32px 16px">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px">
              <tr>
                <td style="background-color:#173c37;padding:24px 30px;border-radius:14px 14px 0 0">
                  <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                    <tr>
                      <td align="center" width="38" height="38" style="width:38px;height:38px;background-color:#b7e4c7;border-radius:11px;color:#173c37;font-size:20px;font-weight:700">E</td>
                      <td style="padding-left:12px;color:#ffffff;font-size:17px;font-weight:700;letter-spacing:.2px">Elyon 360</td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="background-color:#ffffff;padding:34px 30px 28px;border-radius:0 0 14px 14px">
                  <p style="margin:0 0 10px;color:#26805a;font-size:11px;font-weight:700;letter-spacing:1.5px">ACCOUNT SECURITY</p>
                  <h1 style="margin:0 0 14px;color:#173c37;font-size:25px;line-height:1.25">Reset your password</h1>
                  <p style="margin:0 0 24px;color:#53675f;font-size:15px;line-height:1.6">Use the verification code below to reset your Elyon 360 password.</p>
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#eff8f2;border:1px solid #d5eadb;border-radius:12px">
                    <tr>
                      <td align="center" style="padding:20px 14px">
                        <p style="margin:0 0 8px;color:#527266;font-size:10px;font-weight:700;letter-spacing:1.6px">YOUR RESET CODE</p>
                        <p style="margin:0;color:#173c37;font-family:Arial,Helvetica,sans-serif;font-size:32px;font-weight:700;letter-spacing:8px;line-height:1.35">${safeCode}</p>
                      </td>
                    </tr>
                  </table>
                  <p style="margin:20px 0 0;color:#53675f;font-size:14px;line-height:1.6">This code expires in <strong style="color:#183d35">10 minutes</strong>.</p>
                  <p style="margin:14px 0 0;padding-top:16px;border-top:1px solid #e7eeea;color:#687a72;font-size:13px;line-height:1.6">If you did not request a password reset, you can ignore this email. Your password will not change unless the code is used.</p>
                </td>
              </tr>
              <tr>
                <td align="center" style="padding:18px 12px;color:#7a8982;font-size:11px;line-height:1.5">Elyon 360 · Account security</td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    `,
  });
}

export async function sendWelcomeEmail(email, name) {
  if (!configured()) throw new Error('Welcome email is not configured');
  const safeName = escapeHtml(name || 'there');
  const transport = createTransport();
  await transport.sendMail({
    from: process.env.SMTP_FROM,
    to: email,
    subject: 'Welcome to Elyon 360',
    text: `Welcome to Elyon 360, ${name || 'there'}!\n\nYour account is ready. Sign in with the password you chose when you registered.\n\nWe are glad you are here.`,
    html: `
      <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">Your Elyon 360 account is ready. Welcome aboard!</div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#eef5ff;margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;color:#172b4d">
        <tr><td align="center" style="padding:32px 16px">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px">
            <tr><td style="background-color:#155eef;padding:24px 30px;border-radius:14px 14px 0 0">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
                <td align="center" width="38" height="38" style="width:38px;height:38px;background-color:#dbeafe;border-radius:11px;color:#155eef;font-size:20px;font-weight:700">E</td>
                <td style="padding-left:12px;color:#ffffff;font-size:17px;font-weight:700;letter-spacing:.2px">Elyon 360</td>
              </tr></table>
            </td></tr>
            <tr><td style="background-color:#ffffff;padding:36px 30px 30px;border-radius:0 0 14px 14px">
              <p style="margin:0 0 10px;color:#155eef;font-size:11px;font-weight:700;letter-spacing:1.5px">WELCOME ABOARD</p>
              <h1 style="margin:0 0 14px;color:#172b4d;font-size:26px;line-height:1.25">Your account is ready, ${safeName}!</h1>
              <p style="margin:0 0 22px;color:#52627a;font-size:15px;line-height:1.7">We are happy to have you with us. Elyon 360 brings your day-to-day finances into one clear place, so you can focus on what matters.</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#eff6ff;border:1px solid #dbeafe;border-radius:12px"><tr>
                <td style="padding:18px 20px;color:#334b70;font-size:14px;line-height:1.7"><strong style="color:#172b4d">Ready when you are</strong><br>Sign in using the password you chose when you registered.</td>
              </tr></table>
              <p style="margin:22px 0 0;color:#52627a;font-size:14px;line-height:1.7">If you have questions, contact the person who set up your account. We look forward to helping you get started.</p>
            </td></tr>
            <tr><td align="center" style="padding:18px 12px;color:#7b8ba5;font-size:11px;line-height:1.5">Elyon 360 - Welcome to your account</td></tr>
          </table>
        </td></tr>
      </table>
    `,
  });
}

export async function sendUserPasswordSetupEmail(email, name, setupUrl) {
  if (!configured()) throw new Error('Account setup email is not configured');
  const safeName = escapeHtml(name || 'there');
  const safeUrl = escapeHtml(setupUrl);
  const transport = createTransport();
  await transport.sendMail({
    from: process.env.SMTP_FROM,
    to: email,
    subject: 'Set up your Elyon 360 account',
    text: `Hello ${name || 'there'},\n\nYour Elyon 360 account is ready. Use this one-time link within 24 hours to choose your password:\n\n${setupUrl}\n\nIf you were not expecting this invitation, contact your administrator.`,
    html: `
      <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">Set a password to finish setting up your Elyon 360 account.</div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#eef5ff;margin:0;padding:0;font-family:Arial,Helvetica,sans-serif;color:#172b4d">
        <tr><td align="center" style="padding:32px 16px">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px">
            <tr><td style="background:#155eef;padding:24px 30px;border-radius:14px 14px 0 0;color:#fff;font-size:18px;font-weight:700">Elyon 360</td></tr>
            <tr><td style="background:#fff;padding:36px 30px 30px;border-radius:0 0 14px 14px">
              <p style="margin:0 0 10px;color:#155eef;font-size:11px;font-weight:700;letter-spacing:1.5px">ACCOUNT INVITATION</p>
              <h1 style="margin:0 0 14px;color:#172b4d;font-size:25px;line-height:1.3">Welcome, ${safeName}</h1>
              <p style="margin:0 0 24px;color:#52627a;font-size:15px;line-height:1.7">Your administrator created an Elyon 360 account for you. Set a password to finish setup.</p>
              <p style="margin:0 0 24px"><a href="${safeUrl}" style="display:inline-block;padding:13px 22px;border-radius:9px;background:#155eef;color:#fff;text-decoration:none;font-size:15px;font-weight:700">Set up your password</a></p>
              <p style="margin:0;color:#52627a;font-size:14px;line-height:1.7">This one-time link expires in <strong>24 hours</strong>. If you were not expecting this invitation, contact your administrator.</p>
              <p style="margin:22px 0 0;padding-top:16px;border-top:1px solid #e4eaf4;color:#718096;font-size:12px;line-height:1.6">If the button does not work, copy and paste this address into your browser:<br><span style="word-break:break-all">${safeUrl}</span></p>
            </td></tr>
            <tr><td align="center" style="padding:18px 12px;color:#7b8ba5;font-size:11px">Elyon 360 · Account setup</td></tr>
          </table>
        </td></tr>
      </table>
    `,
  });
}
