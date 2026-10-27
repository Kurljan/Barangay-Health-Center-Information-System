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
  const loginUrl = `${config.appUrl || 'http://localhost:3000'}/app.html`;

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

module.exports = {
  getMailer,
  maskEmail,
  sendOtpEmail,
  sendNewAccountEmail,
  testSmtpConnection,
};
