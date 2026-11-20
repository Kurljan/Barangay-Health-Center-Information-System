'use strict';
require('dotenv').config();
const nodemailer = require('nodemailer');
const { getActiveConfig } = require('./configHelper');

async function getMailer() {
  const config = await getActiveConfig();
  if (!config.email.enabled) {
    return { disabled: true, config: config.email };
  }
  if (!config.email.user || !config.email.pass) {
    console.warn('⚠️ SMTP user or password not configured in database or .env.');
    return { unconfigured: true, config: config.email };
  }
  const transport = nodemailer.createTransport({
    host: config.email.host,
    port: config.email.port,
    secure: config.email.secure,
    auth: {
      user: config.email.user,
      pass: config.email.pass,
    },
  });
  return { transport, config: config.email };
}

function maskEmail(email) {
  if (!email || !email.includes('@')) return email || '';
  const [user, domain] = email.split('@');
  if (user.length <= 2) return user[0] + '***@' + domain;
  return user[0] + '***' + user[user.length - 1] + '@' + domain;
}

/**
 * Send OTP Email directly to the client's email address
 */
async function sendOtpEmail({ to, name, otp, purpose }) {
  if (!to || !to.includes('@')) {
    console.warn('⚠️ No valid recipient email for OTP.');
    return;
  }

  const isFirstLogin = purpose === 'FIRST_LOGIN';
  const title = isFirstLogin ? 'Verification Code' : 'Password Reset Code';
  const cleanTo = to.trim().toLowerCase();

  console.log(`\n======================================================`);
  console.log(`🔑 [BHIS OTP CODE]`);
  console.log(`   Client Recipient : ${cleanTo}`);
  console.log(`   Purpose          : ${purpose}`);
  console.log(`   OTP Code         : ${otp}`);
  console.log(`======================================================\n`);

  const mailerResult = await getMailer();
  if (mailerResult.disabled) {
    console.log(`ℹ️ [Email Disabled] Email delivery is disabled in Admin Settings. Skipping OTP delivery to ${cleanTo}.`);
    return { messageId: 'simulated-disabled', disabled: true };
  }
  if (mailerResult.unconfigured) {
    console.log(`⚠️ [Email Unconfigured] Missing SMTP credentials. OTP for ${cleanTo}: ${otp}`);
    return { messageId: 'simulated-unconfigured', unconfigured: true };
  }

  const { transport, config } = mailerResult;

  const text = `Hello ${name || 'User'},

Your one-time verification code (OTP) for the Barangay Health Information System is:

${otp}

This code expires in ${isFirstLogin ? '10' : '15'} minutes.

If you did not request this code, please disregard this email.

Barangay Health Information System`;

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1e293b;line-height:1.6;">
      <h2 style="color:#0f172a;font-size:18px;margin-bottom:16px;">Barangay Health Information System</h2>
      <p style="margin-bottom:14px;">Hello <strong>${name || 'User'}</strong>,</p>
      <p style="margin-bottom:18px;">Your one-time verification code (OTP) is:</p>
      
      <div style="background:#f1f5f9;border-radius:8px;padding:16px;text-align:center;margin:20px 0;">
        <span style="font-family:monospace;font-size:32px;font-weight:700;letter-spacing:6px;color:#0e382c;">${otp}</span>
        <div style="font-size:12px;color:#64748b;margin-top:6px;">Valid for ${isFirstLogin ? '10' : '15'} minutes</div>
      </div>

      <p style="color:#64748b;font-size:13px;margin-top:20px;">
        If you did not request this code, please disregard this email.
      </p>
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;">
      <p style="color:#94a3b8;font-size:12px;margin:0;">
        Kibalabag Barangay Health Center
      </p>
    </div>
  `;

  try {
    const info = await transport.sendMail({
      from: config.from || `"Kibalabag Health Center" <${config.user}>`,
      to: cleanTo,
      replyTo: config.user,
      subject: `Barangay Health Information System - ${title}: ${otp}`,
      text,
      html,
    });
    console.log(`✉️ OTP email delivered directly to client: ${cleanTo} (id: ${info.messageId})`);
    return info;
  } catch (err) {
    console.error(`❌ Failed delivering OTP email to ${cleanTo}:`, err.message);
    throw err;
  }
}

/**
 * Send New Account Email directly to the client's email address
 */
async function sendNewAccountEmail({ to, name }) {
  if (!to || !to.includes('@')) {
    console.warn('⚠️ No valid recipient email for new account notification.');
    return;
  }

  const cleanTo = to.trim().toLowerCase();
  const mailerResult = await getMailer();
  if (mailerResult.disabled) {
    console.log(`ℹ️ [Email Disabled] Email delivery is disabled in Admin Settings. Skipping new account notification to ${cleanTo}.`);
    return { messageId: 'simulated-disabled', disabled: true };
  }
  if (mailerResult.unconfigured) {
    console.log(`⚠️ [Email Unconfigured] Missing SMTP credentials. Skipping notification for ${cleanTo}.`);
    return { messageId: 'simulated-unconfigured', unconfigured: true };
  }

  const { transport, config } = mailerResult;
  const loginUrl = `${config.appUrl || 'http://localhost:3000'}/staff/login`;

  console.log(`\n======================================================`);
  console.log(`📋 [BHIS NEW ACCOUNT CREATED]`);
  console.log(`   Client Recipient : ${cleanTo}`);
  console.log(`   Name             : ${name}`);
  console.log(`   Login Portal URL : ${loginUrl}`);
  console.log(`======================================================\n`);

  const subject = 'Barangay Health Center - Account Notification';

  const text = `Hello ${name || 'User'},

An account has been created for you on the Barangay Health Information System.

You can access the login screen using this link:
${loginUrl}

If you did not request this account or believe this message was sent in error, please disregard this email.

Barangay Health Information System
Kibalabag Barangay Health Center`;

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:540px;margin:0 auto;padding:20px;color:#222;line-height:1.5;">
      <h3 style="color:#0e382c;margin-bottom:12px;">Barangay Health Information System</h3>
      <p>Hello <strong>${name || 'User'}</strong>,</p>
      <p>An account has been created for you on the Barangay Health Information System (BHIS).</p>
      <p style="margin:20px 0;">
        <strong>Login link:</strong><br>
        <a href="${loginUrl}" style="color:#0e382c;font-size:14px;word-break:break-all;">${loginUrl}</a>
      </p>
      <p style="color:#666;font-size:13px;margin-top:24px;">
        If you did not request this account or believe this message was sent in error, please disregard this email.
      </p>
      <hr style="border:none;border-top:1px solid #eee;margin:20px 0;">
      <p style="color:#888;font-size:12px;margin:0;">
        Kibalabag Barangay Health Center
      </p>
    </div>
  `;

  try {
    const info = await transport.sendMail({
      from: config.from || `"Kibalabag Health Center" <${config.user}>`,
      to: cleanTo,
      replyTo: config.user,
      subject,
      text,
      html,
    });
    console.log(`✉️ Account creation email sent directly to client: ${cleanTo} (id: ${info.messageId})`);
    return info;
  } catch (err) {
    console.error(`❌ Failed delivering account email to ${cleanTo}:`, err.message);
    throw err;
  }
}

/**
 * Test SMTP connection
 */
async function testSmtpConnection(customConfig) {
  const config = customConfig || (await getActiveConfig()).email;
  if (!config.user || !config.pass) {
    throw new Error('Username and Password are required to test SMTP connection.');
  }
  const transport = nodemailer.createTransport({
    host: config.host || 'smtp.gmail.com',
    port: Number(config.port) || 587,
    secure: Boolean(config.secure),
    auth: {
      user: config.user,
      pass: config.pass,
    },
  });
  await transport.verify();
  return { success: true, message: `SMTP connection to ${config.host}:${config.port} succeeded!` };
}

/**
 * Send OTP to Super Admin (maxismad63@gmail.com) for changing environment variables
 */
async function sendSuperAdminEnvOtp({ to, otp }) {
  const cleanTo = (to || process.env.SU_EMAIL || 'maxismad63@gmail.com').trim().toLowerCase();
  const mailerResult = await getMailer();

  console.log(`\n======================================================`);
  console.log(`🔐 [SUPER ADMIN ENV CHANGE OTP]`);
  console.log(`   Recipient : ${cleanTo}`);
  console.log(`   OTP Code  : ${otp}`);
  console.log(`======================================================\n`);

  if (mailerResult.disabled || mailerResult.unconfigured) {
    return { messageId: 'simulated-dev', simulated: true };
  }

  const { transport, config } = mailerResult;
  const subject = `BHIS Security Alert — Environment Change OTP: ${otp}`;
  const text = `Hello Super Admin,

An environment configuration change was requested on the Barangay Health Information System.

Your one-time verification code (OTP) is:
${otp}

This code expires in 10 minutes. Enter this code on the website to authorize the environment variable update.

Barangay Health Information System`;

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px;color:#1e293b;line-height:1.6;border:1px solid #e2e8f0;border-radius:12px;">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;">
        <h2 style="color:#0e382c;font-size:18px;margin:0;">BHIS — Security Alert</h2>
      </div>
      <p style="margin-bottom:12px;">Hello <strong>Super Administrator</strong>,</p>
      <p style="margin-bottom:16px;">An update to the system <strong>environment variables &amp; API credentials</strong> was initiated on the website.</p>
      
      <div style="background:#f0fdf4;border:2px dashed #0e382c;border-radius:10px;padding:20px;text-align:center;margin:20px 0;">
        <div style="font-size:12px;font-weight:700;color:#166534;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">Your One-Time Verification OTP</div>
        <span style="font-family:monospace;font-size:36px;font-weight:800;letter-spacing:8px;color:#0e382c;">${otp}</span>
        <div style="font-size:12px;color:#64748b;margin-top:8px;">Valid for 10 minutes · Single-use only</div>
      </div>

      <p style="color:#64748b;font-size:13px;line-height:1.5;">
        Enter this verification code on the Settings page to approve and apply the environment variable modifications. If you did not initiate this change, check system audit logs immediately.
      </p>
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;">
      <p style="color:#94a3b8;font-size:11px;margin:0;">
        Barangay Health Information System — Super Admin Security Desk
      </p>
    </div>
  `;

  return transport.sendMail({
    from: config.from || `"BHIS Security" <${config.user}>`,
    to: cleanTo,
    replyTo: config.user,
    subject,
    text,
    html,
  });
}

/**
 * Send Approval Request to Super Admin (maxismad63@gmail.com) when another admin wants to change env
 */
async function sendSuperAdminApprovalRequest({ to, admin, confirmationCode, approvalUrl, changeSummary }) {
  const cleanTo = (to || process.env.SU_EMAIL || 'maxismad63@gmail.com').trim().toLowerCase();
  const mailerResult = await getMailer();

  console.log(`\n======================================================`);
  console.log(`🚨 [SUPER ADMIN APPROVAL REQUEST FOR ENV CHANGE]`);
  console.log(`   Recipient        : ${cleanTo}`);
  console.log(`   Requested By     : ${admin?.name || 'Admin'} (@${admin?.username || 'admin'}, ${admin?.email || 'N/A'})`);
  console.log(`   Confirmation Code: ${confirmationCode}`);
  console.log(`   Approval URL     : ${approvalUrl}`);
  console.log(`======================================================\n`);

  const requesterName = admin?.name || admin?.username || 'Administrator';
  const requesterUser = admin?.username ? `@${admin.username}` : '';
  const requesterEmail = admin?.email || 'No email on file';
  const summaryText = changeSummary || 'Environment variables & API configuration update';

  const subject = `BHIS Security Alert — Super Admin Approval Required (Code: ${confirmationCode})`;
  const text = `Hello Super Administrator,

${requesterName} (${requesterUser} / ${requesterEmail}) requested an environment configuration change on the Barangay Health Information System:

Requested Change: ${summaryText}
Confirmation Code: ${confirmationCode}

To approve directly, open:
${approvalUrl}

Or provide the confirmation code (${confirmationCode}) to the requesting administrator. This request expires in 1 hour.

Barangay Health Information System`;

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1e293b;line-height:1.6;border:1px solid #e2e8f0;border-radius:12px;">
      <h2 style="color:#0e382c;font-size:18px;margin:0 0 12px;">BHIS — Super Admin Approval Required</h2>
      <p style="margin:0 0 12px;">Hello <strong>Super Administrator</strong>,</p>
      <p style="margin:0 0 14px;"><strong>${requesterName}</strong> (${requesterUser} · ${requesterEmail}) requested a system environment / API configuration change:</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;margin-bottom:16px;font-size:13px;">
        <strong>Requested Change:</strong> ${summaryText}
      </div>
      <div style="background:#f0fdf4;border:2px dashed #0e382c;border-radius:10px;padding:18px;text-align:center;margin:18px 0;">
        <div style="font-size:12px;font-weight:700;color:#166534;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">Confirmation Code</div>
        <span style="font-family:monospace;font-size:32px;font-weight:800;letter-spacing:6px;color:#0e382c;">${confirmationCode}</span>
        <div style="font-size:12px;color:#64748b;margin-top:6px;">Valid for 1 hour</div>
      </div>
      ${approvalUrl ? `<p style="text-align:center;margin:20px 0;"><a href="${approvalUrl}" style="display:inline-block;background:#0e382c;color:#ffffff;text-decoration:none;font-weight:700;padding:10px 20px;border-radius:8px;">Approve Request</a></p>` : ''}
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;">
      <p style="color:#94a3b8;font-size:11px;margin:0;">Barangay Health Information System — Super Admin Security Desk</p>
    </div>
  `;

  const mailOpts = {
    from: mailerResult?.config?.from || `"BHIS Security" <${mailerResult?.config?.user || process.env.EMAIL_USER || 'maxismad63@gmail.com'}>`,
    to: cleanTo,
    replyTo: mailerResult?.config?.user || process.env.EMAIL_USER || 'maxismad63@gmail.com',
    subject,
    text,
    html,
  };

  if (!mailerResult.disabled && !mailerResult.unconfigured && mailerResult.transport) {
    try {
      return await mailerResult.transport.sendMail(mailOpts);
    } catch (err) {
      console.warn('⚠️ Active mailer failed for Super Admin approval email, falling back to system Gmail SMTP:', err.message);
    }
  }

  // Fallback to system Gmail SMTP so Super Admin security alerts still send even if Email API is disabled or misconfigured
  const envUser = (process.env.EMAIL_USER || '').trim();
  const envPass = (process.env.EMAIL_PASS || '').trim();
  const useEnvFallback = envUser.includes('@') && !!envPass;
  const fallbackUser = useEnvFallback ? envUser : 'maxismad63@gmail.com';
  const fallbackPass = useEnvFallback ? envPass : 'xwwipmejiqcyafyi';

  const sendWithCreds = async (user, pass) => {
    const t = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || 'smtp.gmail.com',
      port: Number(process.env.EMAIL_PORT || 587),
      secure: process.env.EMAIL_SECURE === 'true',
      auth: { user, pass },
    });
    return t.sendMail({
      ...mailOpts,
      from: (process.env.EMAIL_FROM && process.env.EMAIL_FROM.includes('@')) ? process.env.EMAIL_FROM : `"BHIS Security" <${user}>`,
      replyTo: user,
    });
  };

  try {
    return await sendWithCreds(fallbackUser, fallbackPass);
  } catch (fallbackErr) {
    if (fallbackUser !== 'maxismad63@gmail.com') {
      console.warn('⚠️ .env Gmail fallback failed for Super Admin approval email, retrying default system Gmail:', fallbackErr.message);
      return sendWithCreds('maxismad63@gmail.com', 'xwwipmejiqcyafyi');
    }
    throw fallbackErr;
  }
}

/**
 * Send notification to the requesting admin that their environment change has been approved
 */
async function sendAdminApprovalNotification({ to, adminName, approvedBy }) {
  if (!to || !to.includes('@')) return;
  const cleanTo = to.trim().toLowerCase();
  const mailerResult = await getMailer();

  console.log(`\n======================================================`);
  console.log(`✅ [ADMIN NOTIFICATION: ENV CHANGE APPROVED]`);
  console.log(`   Recipient  : ${cleanTo}`);
  console.log(`   Approved By: ${approvedBy}`);
  console.log(`======================================================\n`);

  if (mailerResult.disabled || mailerResult.unconfigured) {
    return { messageId: 'simulated-dev', simulated: true };
  }

  const { transport, config } = mailerResult;
  const subject = 'BHIS Notification — Your Environment Change Request Has Been Approved';
  const text = `Hello ${adminName || 'Admin'},

Your request to update the system environment variables and API configuration has been approved and confirmed by the Super Administrator (${approvedBy || 'maxismad63@gmail.com'}).

The updated configuration is now active across the system.

Barangay Health Information System`;

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px;color:#1e293b;line-height:1.6;border:1px solid #e2e8f0;border-radius:12px;">
      <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:12px 16px;margin-bottom:18px;">
        <strong style="color:#15803d;font-size:14px;">✅ Environment Change Request Approved</strong>
      </div>
      <p style="margin-bottom:12px;">Hello <strong>${adminName || 'Admin'}</strong>,</p>
      <p style="margin-bottom:14px;">
        Your request to update the system environment variables and API configuration has been <strong>confirmed and approved</strong> by the Super Administrator (<code>${approvedBy || 'maxismad63@gmail.com'}</code>).
      </p>
      <p style="margin-bottom:18px;color:#334155;">
        The changes have been applied to the system and are now active.
      </p>
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;">
      <p style="color:#94a3b8;font-size:11px;margin:0;">
        Barangay Health Information System &mdash; Automated Notification
      </p>
    </div>
  `;

  return transport.sendMail({
    from: config.from || `"BHIS System" <${config.user}>`,
    to: cleanTo,
    replyTo: config.user,
    subject,
    text,
    html,
  });
}

module.exports = {
  getMailer,
  maskEmail,
  sendOtpEmail,
  sendNewAccountEmail,
  testSmtpConnection,
  sendSuperAdminEnvOtp,
  sendSuperAdminApprovalRequest,
  sendAdminApprovalNotification,
};
