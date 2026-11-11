'use strict';
const fs = require('fs');
const path = require('path');
const Settings = require('../models/Settings');
const EnvChangeRequest = require('../models/EnvChangeRequest');
const { createAuditLog } = require('../middleware/audit');
const { getActiveConfig, invalidateConfigCache, getRawSettings } = require('../utils/configHelper');
const { 
  testSmtpConnection, 
  sendSuperAdminEnvOtp, 
  sendSuperAdminApprovalRequest, 
  sendAdminApprovalNotification, 
  maskEmail 
} = require('../utils/mailer');
const { sendSms } = require('../utils/sms');
const { syncScheduleToGoogleCalendarAndTasks } = require('../utils/googleCalendar');

/**
 * Strips/masks raw secret credentials before sending settings to client
 */
function sanitizeSettingsForAdmin(settingsDoc) {
  const s = typeof settingsDoc.toObject === 'function' ? settingsDoc.toObject() : { ...settingsDoc };
  if (s.emailPass) s.emailPass = '••••••••';
  if (s.smsApiKey) s.smsApiKey = '••••••••';
  if (s.googleClientSecret) s.googleClientSecret = '••••••••';
  if (s.reCaptchaSecretKey) s.reCaptchaSecretKey = '••••••••';
  if (s.googleCalendarClientSecret) s.googleCalendarClientSecret = '••••••••';
  if (s.googleCalendarRefreshToken) s.googleCalendarRefreshToken = '••••••••';
  if (s.googleCalendarAccessToken) s.googleCalendarAccessToken = '••••••••';
  return s;
}

/**
 * Synchronizes updated environment variables directly to backend/.env file and process.env
 */
function syncEnvFile(body) {
  try {
    const envPath = path.join(__dirname, '..', '.env');
    if (!fs.existsSync(envPath)) return;
    let content = fs.readFileSync(envPath, 'utf8');

    const envMap = {};
    if (body.googleClientId !== undefined) envMap['GOOGLE_CLIENT_ID'] = body.googleClientId.trim();
    if (body.emailEnabled !== undefined) envMap['EMAIL_ENABLED'] = Boolean(body.emailEnabled);
    if (body.emailHost !== undefined) envMap['EMAIL_HOST'] = body.emailHost.trim();
    if (body.emailPort !== undefined) envMap['EMAIL_PORT'] = body.emailPort;
    if (body.emailSecure !== undefined) envMap['EMAIL_SECURE'] = Boolean(body.emailSecure);
    if (body.emailUser !== undefined) envMap['EMAIL_USER'] = body.emailUser.trim();
    if (body.emailPass && body.emailPass.trim() && !body.emailPass.includes('••••')) envMap['EMAIL_PASS'] = body.emailPass.trim();
    if (body.emailFrom !== undefined) envMap['EMAIL_FROM'] = body.emailFrom.trim();
    if (body.appUrl !== undefined) envMap['APP_URL'] = body.appUrl.trim();
    if (body.reCaptchaEnabled !== undefined) envMap['RECAPTCHA_ENABLED'] = Boolean(body.reCaptchaEnabled);
    if (body.reCaptchaSiteKey !== undefined) envMap['RECAPTCHA_SITE_KEY'] = body.reCaptchaSiteKey.trim();
    if (body.reCaptchaSecretKey && body.reCaptchaSecretKey.trim() && !body.reCaptchaSecretKey.includes('••••')) envMap['RECAPTCHA_SECRET_KEY'] = body.reCaptchaSecretKey.trim();
    if (body.smsEnabled !== undefined) envMap['SMS_ENABLED'] = Boolean(body.smsEnabled);
    if (body.smsApiKey && body.smsApiKey.trim() && !body.smsApiKey.includes('••••')) {
      envMap['SEMAPHORE_API_KEY'] = body.smsApiKey.trim();
      envMap['TEXTBEE_API_KEY'] = body.smsApiKey.trim();
    }
    if (body.smsSenderName !== undefined) {
      envMap['SEMAPHORE_SENDER_NAME'] = body.smsSenderName.trim();
      envMap['TEXTBEE_DEVICE_ID'] = body.smsSenderName.trim();
    }
    if (body.googleCalendarEnabled !== undefined) envMap['GOOGLE_CALENDAR_ENABLED'] = Boolean(body.googleCalendarEnabled);
    if (body.googleCalendarId !== undefined) envMap['GOOGLE_CALENDAR_ID'] = body.googleCalendarId.trim() || 'primary';
    if (body.googleCalendarClientId !== undefined) envMap['GOOGLE_CALENDAR_CLIENT_ID'] = body.googleCalendarClientId.trim();
    if (body.googleCalendarClientSecret && body.googleCalendarClientSecret.trim() && !body.googleCalendarClientSecret.includes('••••')) {
      envMap['GOOGLE_CALENDAR_CLIENT_SECRET'] = body.googleCalendarClientSecret.trim();
    }
    if (body.googleCalendarRefreshToken && body.googleCalendarRefreshToken.trim() && !body.googleCalendarRefreshToken.includes('••••')) {
      envMap['GOOGLE_CALENDAR_REFRESH_TOKEN'] = body.googleCalendarRefreshToken.trim();
    }
    if (body.googleCalendarAccessToken && body.googleCalendarAccessToken.trim() && !body.googleCalendarAccessToken.includes('••••')) {
      envMap['GOOGLE_CALENDAR_ACCESS_TOKEN'] = body.googleCalendarAccessToken.trim();
    }

    for (const [key, val] of Object.entries(envMap)) {
      if (val === undefined || val === null) continue;
      const strVal = String(val);
      const regex = new RegExp(`^${key}=.*$`, 'm');
      if (regex.test(content)) {
        content = content.replace(regex, `${key}=${strVal}`);
      } else {
        content += `\n${key}=${strVal}`;
      }
      process.env[key] = strVal;
    }

    fs.writeFileSync(envPath, content, 'utf8');
    console.log('✅ Synchronized updated environment variables to .env file');
  } catch (err) {
    console.error('⚠️ Failed to sync .env file:', err.message);
  }
}

/**
 * Apply setting fields from request payload
 */
function applySettingsBody(settings, body) {
  // 1. Facility & Barangay Identity
  if (body.barangayName !== undefined) settings.barangayName = body.barangayName.trim();
  if (body.municipality !== undefined) settings.municipality = body.municipality.trim();
  if (body.healthCenterName !== undefined) settings.healthCenterName = body.healthCenterName.trim();
  if (body.address !== undefined) settings.address = body.address.trim();
  if (body.contact !== undefined) settings.contact = body.contact.trim();

  // 2. Google OAuth Integration
  if (body.googleAuthEnabled !== undefined) settings.googleAuthEnabled = Boolean(body.googleAuthEnabled);
  if (body.googleClientId !== undefined) settings.googleClientId = body.googleClientId.trim();
  if (body.googleClientSecret !== undefined) settings.googleClientSecret = body.googleClientSecret.trim();

  // 3. Email / SMTP Service Integration
  if (body.emailEnabled !== undefined) settings.emailEnabled = Boolean(body.emailEnabled);
  if (body.emailHost !== undefined) settings.emailHost = body.emailHost.trim();
  if (body.emailPort !== undefined) settings.emailPort = Number(body.emailPort) || 587;
  if (body.emailSecure !== undefined) settings.emailSecure = Boolean(body.emailSecure);
  if (body.emailUser !== undefined) settings.emailUser = body.emailUser.trim();
  if (body.emailPass && body.emailPass.trim() && !body.emailPass.includes('••••')) {
    settings.emailPass = body.emailPass.trim();
  }
  if (body.emailFrom !== undefined) settings.emailFrom = body.emailFrom.trim();
  if (body.appUrl !== undefined) settings.appUrl = body.appUrl.trim();

  // 4. SMS Notification Integration
  if (body.smsEnabled !== undefined) settings.smsEnabled = Boolean(body.smsEnabled);
  if (body.smsApiKey !== undefined && !body.smsApiKey.includes('••••')) {
    settings.smsApiKey = body.smsApiKey.trim();
  }
  if (body.smsSenderName !== undefined) settings.smsSenderName = body.smsSenderName.trim();

  // 5. Google reCAPTCHA v2 Integration
  if (body.reCaptchaEnabled !== undefined) settings.reCaptchaEnabled = Boolean(body.reCaptchaEnabled);
  if (body.reCaptchaSiteKey !== undefined) settings.reCaptchaSiteKey = body.reCaptchaSiteKey.trim();
  if (body.reCaptchaSecretKey !== undefined && !body.reCaptchaSecretKey.includes('••••')) {
    settings.reCaptchaSecretKey = body.reCaptchaSecretKey.trim();
  }

  // 6. Google Calendar & Tasks Automated Schedule Sync API
  if (body.googleCalendarEnabled !== undefined) settings.googleCalendarEnabled = Boolean(body.googleCalendarEnabled);
  if (body.googleCalendarId !== undefined) settings.googleCalendarId = body.googleCalendarId.trim() || 'primary';
  if (body.googleCalendarClientId !== undefined) settings.googleCalendarClientId = body.googleCalendarClientId.trim();
  if (body.googleCalendarClientSecret !== undefined && !body.googleCalendarClientSecret.includes('••••')) {
    settings.googleCalendarClientSecret = body.googleCalendarClientSecret.trim();
  }
  if (body.googleCalendarRefreshToken !== undefined && !body.googleCalendarRefreshToken.includes('••••')) {
    settings.googleCalendarRefreshToken = body.googleCalendarRefreshToken.trim();
  }
  if (body.googleCalendarAccessToken !== undefined && !body.googleCalendarAccessToken.includes('••••')) {
    settings.googleCalendarAccessToken = body.googleCalendarAccessToken.trim();
  }
}

/**
 * Summarize changes for email alerts
 */
function summarizeChanges(body) {
  const parts = [];
  if (body.googleAuthEnabled !== undefined) parts.push(`Google Auth: ${body.googleAuthEnabled ? 'Enabled' : 'Disabled'}`);
  if (body.googleClientId) parts.push(`Google Client ID: ${body.googleClientId}`);
  if (body.emailEnabled !== undefined) parts.push(`Email Notifications: ${body.emailEnabled ? 'Enabled' : 'Disabled'}`);
  if (body.emailHost) parts.push(`SMTP Host: ${body.emailHost}`);
  if (body.emailPort) parts.push(`SMTP Port: ${body.emailPort}`);
  if (body.emailUser) parts.push(`SMTP User: ${body.emailUser}`);
  if (body.emailPass) parts.push(`SMTP Password: [Updated]`);
  if (body.emailFrom) parts.push(`Email Sender From: ${body.emailFrom}`);
  if (body.appUrl) parts.push(`Portal URL: ${body.appUrl}`);
  if (body.smsEnabled !== undefined) parts.push(`SMS Gateway: ${body.smsEnabled ? 'Enabled' : 'Disabled'}`);
  if (body.smsApiKey) parts.push(`SMS API Key: [Updated]`);
  if (body.smsSenderName) parts.push(`SMS Sender Name: ${body.smsSenderName}`);
  if (body.reCaptchaEnabled !== undefined) parts.push(`reCAPTCHA: ${body.reCaptchaEnabled ? 'Enabled' : 'Disabled'}`);
  if (body.reCaptchaSiteKey) parts.push(`reCAPTCHA Site Key: ${body.reCaptchaSiteKey}`);
  if (body.googleCalendarEnabled !== undefined) parts.push(`Google Calendar & Tasks API: ${body.googleCalendarEnabled ? 'Enabled' : 'Disabled'}`);
  if (body.googleCalendarId) parts.push(`Google Calendar ID: ${body.googleCalendarId}`);
  if (body.googleCalendarClientId) parts.push(`Google Calendar Client ID: ${body.googleCalendarClientId}`);
  if (body.googleCalendarRefreshToken) parts.push(`Google Calendar Refresh Token: [Updated]`);
  if (body.googleCalendarAccessToken) parts.push(`Google Calendar OAuth Access Token: [Updated]`);
  return parts.length ? parts.join('\n') : 'Environment and API settings configuration update';
}

/**
 * Get health center and barangay settings (Singleton)
 * GET /api/settings
 * If admin, returns full settings and active API config (with .env status).
 * If non-admin/public, returns public facility information and public flags.
 */
async function getSettings(req, res) {
  try {
    let settings = await getRawSettings();
    if (!settings) {
      settings = await Settings.findOne() || await Settings.create({});
    }

    const isAdmin = req.user && req.user.role === 'Admin';

    if (isAdmin) {
      const activeConfig = await getActiveConfig();
      const sanitized = sanitizeSettingsForAdmin(settings);
      sanitized.emailEnabled = activeConfig.email.enabled;
      sanitized.smsEnabled = activeConfig.sms.enabled;
      sanitized.googleCalendarEnabled = activeConfig.googleCalendar.enabled;
      if (!sanitized.smsSenderName) {
        sanitized.smsSenderName = activeConfig.sms.senderName || '';
      }
      if (!sanitized.googleCalendarId) {
        sanitized.googleCalendarId = activeConfig.googleCalendar.calendarId || 'primary';
      }
      if (!sanitized.googleCalendarClientId) {
        sanitized.googleCalendarClientId = activeConfig.googleCalendar.clientId || '';
      }

      // Return sanitized configuration for Admin UI (secrets masked)
      res.json({
        settings: sanitized,
        activeConfig: {
          google: {
            enabled: settings.googleAuthEnabled !== false,
            clientId: settings.googleClientId || '',
            hasEnvFallback: !!process.env.GOOGLE_CLIENT_ID,
            envClientIdMasked: process.env.GOOGLE_CLIENT_ID
              ? process.env.GOOGLE_CLIENT_ID.substring(0, 14) + '••••••••.apps.googleusercontent.com'
              : '',
            isOverridden: !!(settings.googleClientId && settings.googleClientId.trim()),
          },
          email: {
            enabled: activeConfig.email.enabled,
            host: settings.emailHost || process.env.EMAIL_HOST || 'smtp.gmail.com',
            port: settings.emailPort || Number(process.env.EMAIL_PORT) || 587,
            secure: typeof settings.emailSecure === 'boolean' ? settings.emailSecure : (process.env.EMAIL_SECURE === 'true'),
            user: settings.emailUser || '',
            hasPassword: !!(settings.emailPass || process.env.EMAIL_PASS),
            hasEnvFallback: !!(process.env.EMAIL_USER && process.env.EMAIL_PASS),
            envUser: process.env.EMAIL_USER || '',
            from: settings.emailFrom || process.env.EMAIL_FROM || '',
            appUrl: settings.appUrl || process.env.APP_URL || 'http://localhost:3000',
            isOverridden: !!(settings.emailUser && settings.emailUser.trim() && settings.emailPass && settings.emailPass.trim()),
          },
          sms: {
            enabled: activeConfig.sms.enabled,
            apiKey: settings.smsApiKey || '',
            senderName: settings.smsSenderName || activeConfig.sms.senderName || '',
            hasEnvFallback: !!(process.env.TEXTBEE_API_KEY || process.env.SEMAPHORE_API_KEY),
            isOverridden: !!(settings.smsApiKey && settings.smsApiKey.trim()),
          },
          reCaptcha: {
            enabled: settings.reCaptchaEnabled !== undefined ? Boolean(settings.reCaptchaEnabled) : (process.env.RECAPTCHA_ENABLED === 'true'),
            siteKey: settings.reCaptchaSiteKey || process.env.RECAPTCHA_SITE_KEY || '',
            hasSecretKey: !!(settings.reCaptchaSecretKey || process.env.RECAPTCHA_SECRET_KEY),
            hasEnvFallback: !!process.env.RECAPTCHA_SITE_KEY,
            envSiteKey: process.env.RECAPTCHA_SITE_KEY || '',
            isOverridden: !!(settings.reCaptchaSiteKey && settings.reCaptchaSiteKey.trim()),
          },
          googleCalendar: {
            enabled: activeConfig.googleCalendar.enabled,
            calendarId: activeConfig.googleCalendar.calendarId || 'primary',
            clientId: activeConfig.googleCalendar.clientId || '',
            hasClientSecret: !!(settings.googleCalendarClientSecret || process.env.GOOGLE_CALENDAR_CLIENT_SECRET || settings.googleClientSecret || process.env.GOOGLE_CLIENT_SECRET),
            hasRefreshToken: !!(settings.googleCalendarRefreshToken || process.env.GOOGLE_CALENDAR_REFRESH_TOKEN),
            hasAccessToken: !!(settings.googleCalendarAccessToken || process.env.GOOGLE_CALENDAR_ACCESS_TOKEN),
            hasToken: activeConfig.googleCalendar.hasToken,
            hasEnvFallback: activeConfig.googleCalendar.hasEnvFallback,
            envClientIdMasked: (process.env.GOOGLE_CALENDAR_CLIENT_ID || process.env.GOOGLE_CLIENT_ID)
              ? (process.env.GOOGLE_CALENDAR_CLIENT_ID || process.env.GOOGLE_CLIENT_ID).substring(0, 14) + '••••••••.apps.googleusercontent.com'
              : '',
            isOverridden: activeConfig.googleCalendar.isOverridden,
          },
          security: {
            suEmail: (process.env.SU_EMAIL || 'maxismad63@gmail.com').trim().toLowerCase(),
            isCurrentUserSuperAdmin: req.user ? (req.user.email || '').trim().toLowerCase() === (process.env.SU_EMAIL || 'maxismad63@gmail.com').trim().toLowerCase() : false,
          }
        }
      });
    } else {
      // Public / non-admin safe view (no secrets)
      const activeConfig = await getActiveConfig();
      res.json({
        settings: {
          barangayName: settings.barangayName,
          municipality: settings.municipality,
          healthCenterName: settings.healthCenterName,
          address: settings.address,
          contact: settings.contact,
          googleAuthEnabled: activeConfig.google.enabled,
          emailEnabled: activeConfig.email.enabled,
          smsEnabled: activeConfig.sms.enabled,
          reCaptchaEnabled: activeConfig.reCaptcha.enabled,
          reCaptchaSiteKey: activeConfig.reCaptcha.enabled ? (activeConfig.reCaptcha.siteKey || '') : '',
          googleCalendarEnabled: activeConfig.googleCalendar.enabled,
          googleCalendarId: activeConfig.googleCalendar.calendarId || 'primary',
          googleCalendarClientId: activeConfig.googleCalendar.clientId || activeConfig.google.clientId || '',
          googleCalendarHasToken: activeConfig.googleCalendar.hasToken,
        }
      });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Request OTP for Super Admin to authorize environment variable change
 * POST /api/settings/request-env-otp (Admin only)
 */
async function requestEnvOtp(req, res) {
  try {
    const suEmail = (process.env.SU_EMAIL || 'maxismad63@gmail.com').trim().toLowerCase();
    const userEmail = (req.user.email || '').trim().toLowerCase();
    if (req.user.role !== 'Admin' || userEmail !== suEmail) {
      return res.status(403).json({ error: 'Only the Super Administrator (maxismad63@gmail.com) can request an environment change OTP.' });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    global._envSuperAdminOtp = {
      code: otp,
      expiresAt: Date.now() + 10 * 60 * 1000,
    };

    await sendSuperAdminEnvOtp({ to: suEmail, otp });
    res.json({
      success: true,
      message: `A new verification OTP has been sent to ${maskEmail(suEmail)}.`,
      targetEmail: maskEmail(suEmail)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Update health center, barangay, and API configuration
 * PUT /api/settings (Admin only)
 */
async function updateSettings(req, res) {
  try {
    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create({});
    }

    const body = req.body || {};

    const hasEnvChanges = [
      'googleAuthEnabled', 'googleClientId', 'googleClientSecret',
      'emailEnabled', 'emailHost', 'emailPort', 'emailSecure', 'emailUser', 'emailPass', 'emailFrom', 'appUrl',
      'smsEnabled', 'smsApiKey', 'smsSenderName',
      'reCaptchaEnabled', 'reCaptchaSiteKey', 'reCaptchaSecretKey',
      'googleCalendarEnabled', 'googleCalendarId', 'googleCalendarClientId', 'googleCalendarClientSecret', 'googleCalendarRefreshToken', 'googleCalendarAccessToken'
    ].some(k => body[k] !== undefined);

    if (hasEnvChanges) {
      const suEmail = (process.env.SU_EMAIL || 'maxismad63@gmail.com').trim().toLowerCase();
      const suPin = (process.env.SU_PIN || '123456').trim();
      const userEmail = (req.user.email || '').trim().toLowerCase();
      const isSuperAdmin = req.user.role === 'Admin' && userEmail === suEmail;

      if (isSuperAdmin) {
        // Super Admin (maxismad63@gmail.com) flow: Requires 6-digit OTP sent to their Gmail or SU_PIN
        const providedOtp = (body.otp || '').toString().trim();
        const hasValidOtp = providedOtp && (
          providedOtp === suPin ||
          (global._envSuperAdminOtp && global._envSuperAdminOtp.code === providedOtp && Date.now() < global._envSuperAdminOtp.expiresAt)
        );

        if (!hasValidOtp) {
          // Generate new OTP and send alert email to maxismad63@gmail.com
          const otp = Math.floor(100000 + Math.random() * 900000).toString();
          global._envSuperAdminOtp = {
            code: otp,
            expiresAt: Date.now() + 10 * 60 * 1000,
          };
          try {
            await sendSuperAdminEnvOtp({ to: suEmail, otp });
          } catch (e) {
            console.warn('sendSuperAdminEnvOtp error:', e.message);
          }

          return res.json({
            requiresOtp: true,
            targetEmail: maskEmail(suEmail),
            message: `Super Admin Verification: A 6-digit OTP verification code has been sent to ${maskEmail(suEmail)}. Please enter the OTP to authorize and apply environment changes.`,
          });
        }

        // OTP verified successfully
        delete global._envSuperAdminOtp;
      } else {
        // Another Admin flow: maxismad63@gmail.com must receive alert email first and confirm it
        const providedCode = (body.confirmationCode || '').toString().trim();
        const requestId = body.requestId;

        if (providedCode && requestId) {
          const request = await EnvChangeRequest.findById(requestId);
          if (request && request.status === 'pending') {
            const cleanCode = providedCode.trim();
            if (cleanCode === request.confirmationCode || cleanCode === suPin) {
              request.status = 'approved';
              request.approvedBy = suEmail;
              request.approvedAt = new Date();
              await request.save();

              try {
                await sendAdminApprovalNotification({
                  to: request.adminEmail,
                  adminName: request.adminName,
                  approvedBy: suEmail,
                });
              } catch (e) {
                console.warn('sendAdminApprovalNotification error:', e.message);
              }
              // Proceed with saving changes below
            } else {
              return res.status(400).json({ error: 'Invalid confirmation code. The Super Admin (maxismad63@gmail.com) must confirm this request.' });
            }
          } else {
            return res.status(400).json({ error: 'Pending environment change request not found or already processed.' });
          }
        } else {
          // Create pending request and send alert email to maxismad63@gmail.com
          const confirmationCode = Math.floor(100000 + Math.random() * 900000).toString();
          const changeSummary = summarizeChanges(body);

          const reqDoc = await EnvChangeRequest.create({
            adminId: req.user._id,
            adminName: req.user.name || req.user.username,
            adminUsername: req.user.username,
            adminEmail: req.user.email || 'admin@bhis.local',
            requestedChanges: body,
            confirmationCode,
            status: 'pending',
            expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
          });

          const appUrl = process.env.APP_URL || 'http://localhost:3000';
          const approvalUrl = `${appUrl}/api/settings/direct-approve-env?requestId=${reqDoc._id}&code=${confirmationCode}`;

          try {
            await sendSuperAdminApprovalRequest({
              to: suEmail,
              admin: req.user,
              confirmationCode,
              approvalUrl,
              changeSummary,
            });
          } catch (e) {
            console.warn('sendSuperAdminApprovalRequest error:', e.message);
          }

          return res.json({
            pendingApproval: true,
            requestId: reqDoc._id,
            targetEmail: maskEmail(suEmail),
            message: `Super Admin Approval Required: Only the Super Admin (${maskEmail(suEmail)}) can authorize environment variable changes. An alert email containing the confirmation code has been sent to ${maskEmail(suEmail)}. You will be notified via email once approved.`,
          });
        }
      }
    }

    // Apply settings changes
    applySettingsBody(settings, body);
    await settings.save();
    if (hasEnvChanges) {
      syncEnvFile(body);
    }
    invalidateConfigCache();

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: 'System & API Settings',
      details: hasEnvChanges
        ? 'Updated environment variables and API configuration credentials'
        : 'Updated barangay identity and facility metadata',
    });

    res.json({
      message: 'Settings updated successfully.',
      settings: sanitizeSettingsForAdmin(settings),
      activeConfig: {
        google: {
          enabled: settings.googleAuthEnabled !== false,
          clientId: settings.googleClientId || '',
          isOverridden: !!(settings.googleClientId && settings.googleClientId.trim()),
        },
        email: {
          enabled: settings.emailEnabled !== false,
          host: settings.emailHost || '',
          port: settings.emailPort || 587,
          secure: !!settings.emailSecure,
          user: settings.emailUser || '',
          hasPassword: !!settings.emailPass,
          from: settings.emailFrom || '',
          appUrl: settings.appUrl || '',
          isOverridden: !!(settings.emailUser && settings.emailUser.trim()),
        },
        sms: {
          enabled: !!settings.smsEnabled,
          apiKey: settings.smsApiKey || '',
          senderName: settings.smsSenderName || '',
          isOverridden: !!(settings.smsApiKey && settings.smsApiKey.trim()),
        },
        reCaptcha: {
          enabled: settings.reCaptchaEnabled !== undefined ? Boolean(settings.reCaptchaEnabled) : (process.env.RECAPTCHA_ENABLED === 'true'),
          siteKey: settings.reCaptchaSiteKey || process.env.RECAPTCHA_SITE_KEY || '',
          hasSecretKey: !!(settings.reCaptchaSecretKey || process.env.RECAPTCHA_SECRET_KEY),
          isOverridden: !!(settings.reCaptchaSiteKey && settings.reCaptchaSiteKey.trim()),
        },
        googleCalendar: {
          enabled: settings.googleCalendarEnabled !== undefined ? Boolean(settings.googleCalendarEnabled) : (process.env.GOOGLE_CALENDAR_ENABLED !== 'false'),
          calendarId: settings.googleCalendarId || process.env.GOOGLE_CALENDAR_ID || 'primary',
          clientId: settings.googleCalendarClientId || process.env.GOOGLE_CALENDAR_CLIENT_ID || settings.googleClientId || process.env.GOOGLE_CLIENT_ID || '',
          hasToken: !!(settings.googleCalendarRefreshToken || process.env.GOOGLE_CALENDAR_REFRESH_TOKEN || settings.googleCalendarAccessToken || process.env.GOOGLE_CALENDAR_ACCESS_TOKEN),
          isOverridden: !!(
            (settings.googleCalendarClientId && settings.googleCalendarClientId.trim()) ||
            (settings.googleCalendarRefreshToken && settings.googleCalendarRefreshToken.trim()) ||
            (settings.googleCalendarAccessToken && settings.googleCalendarAccessToken.trim())
          ),
        }
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Confirm and approve an environment change request (by code or Super Admin)
 * POST /api/settings/confirm-env-request (Admin only)
 */
async function confirmEnvRequest(req, res) {
  try {
    const { requestId, code } = req.body || {};
    if (!requestId || !code) {
      return res.status(400).json({ error: 'Request ID and confirmation code are required.' });
    }

    const suEmail = (process.env.SU_EMAIL || 'maxismad63@gmail.com').trim().toLowerCase();
    const suPin = (process.env.SU_PIN || '123456').trim();

    const request = await EnvChangeRequest.findById(requestId);
    if (!request || request.status !== 'pending') {
      return res.status(404).json({ error: 'Environment change request not found, expired, or already processed.' });
    }

    const cleanCode = code.toString().trim();
    const isValid = (cleanCode === request.confirmationCode) || (cleanCode === suPin);
    if (!isValid) {
      return res.status(400).json({ error: 'Invalid confirmation code. Please enter the valid code sent to maxismad63@gmail.com.' });
    }

    let settings = await Settings.findOne() || await Settings.create({});
    applySettingsBody(settings, request.requestedChanges);
    await settings.save();
    syncEnvFile(request.requestedChanges);
    invalidateConfigCache();

    request.status = 'approved';
    request.approvedBy = req.user?.email || suEmail;
    request.approvedAt = new Date();
    await request.save();

    // Send email notification to the requesting admin
    try {
      await sendAdminApprovalNotification({
        to: request.adminEmail,
        adminName: request.adminName,
        approvedBy: suEmail,
      });
    } catch (e) {
      console.warn('Failed sending approval notification to admin:', e.message);
    }

    await createAuditLog({
      userId: req.user?._id || request.adminId,
      username: req.user?.username || request.adminUsername,
      role: req.user?.role || 'Admin',
      action: 'update',
      target: 'System & API Settings',
      details: `Environment change request approved by Super Admin (${suEmail}) for admin @${request.adminUsername}`,
    });

    res.json({
      success: true,
      message: `Environment changes approved and applied successfully! Notification sent to ${request.adminEmail}.`,
      settings: sanitizeSettingsForAdmin(settings),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Check the status of a pending environment change request
 * GET /api/settings/pending-env-request (Admin only)
 */
async function checkPendingEnvRequest(req, res) {
  try {
    const { requestId } = req.query || {};
    if (!requestId) {
      return res.json({ status: 'none' });
    }
    const request = await EnvChangeRequest.findById(requestId);
    if (!request) {
      return res.json({ status: 'not_found' });
    }
    res.json({
      status: request.status,
      approvedBy: request.approvedBy,
      approvedAt: request.approvedAt,
      adminUsername: request.adminUsername,
      adminEmail: request.adminEmail,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Direct one-click approval from email link sent to Super Admin
 * GET /api/settings/direct-approve-env
 */
async function directApproveEnvLink(req, res) {
  try {
    const { requestId, code } = req.query || {};
    const appUrl = process.env.APP_URL || 'http://localhost:3000';
    if (!requestId || !code) {
      return res.status(400).send('Invalid approval link parameters.');
    }

    const suEmail = (process.env.SU_EMAIL || 'maxismad63@gmail.com').trim().toLowerCase();
    const suPin = (process.env.SU_PIN || '123456').trim();

    const request = await EnvChangeRequest.findById(requestId);
    if (!request || request.status !== 'pending') {
      return res.redirect(`${appUrl}/admin-settings?alreadyProcessed=1`);
    }

    const cleanCode = code.toString().trim();
    if (cleanCode !== request.confirmationCode && cleanCode !== suPin) {
      return res.status(400).send('Invalid confirmation code or link has expired.');
    }

    let settings = await Settings.findOne() || await Settings.create({});
    applySettingsBody(settings, request.requestedChanges);
    await settings.save();
    syncEnvFile(request.requestedChanges);
    invalidateConfigCache();

    request.status = 'approved';
    request.approvedBy = suEmail;
    request.approvedAt = new Date();
    await request.save();

    try {
      await sendAdminApprovalNotification({
        to: request.adminEmail,
        adminName: request.adminName,
        approvedBy: suEmail,
      });
    } catch (e) {
      console.warn('Failed sending approval notification:', e.message);
    }

    await createAuditLog({
      userId: request.adminId,
      username: request.adminUsername,
      role: 'Admin',
      action: 'update',
      target: 'System & API Settings',
      details: `Environment change request directly approved via email link by Super Admin (${suEmail}) for admin @${request.adminUsername}`,
    });

    return res.redirect(`${appUrl}/admin-settings?envApproved=1&req=${requestId}`);
  } catch (err) {
    res.status(500).send('Error approving request: ' + err.message);
  }
}

/**
 * Test SMTP Connection on demand
 * POST /api/settings/test-email (Admin only)
 */
async function testEmailConfig(req, res) {
  try {
    const { host, port, secure, user, pass } = req.body || {};
    let testConfig;

    if (host && user && pass && !pass.includes('••••')) {
      testConfig = {
        host: host.trim(),
        port: Number(port) || 587,
        secure: Boolean(secure),
        user: user.trim(),
        pass: pass.trim(),
      };
    } else {
      const active = await getActiveConfig();
      testConfig = active.email;
    }

    const result = await testSmtpConnection(testConfig);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: 'SMTP connection failed: ' + err.message });
  }
}

/**
 * Test SMS delivery using provided or active TextBee / Semaphore configuration
 * POST /api/settings/test-sms (Admin only)
 */
async function testSmsConfig(req, res) {
  try {
    const { to, message, apiKey, senderName } = req.body || {};
    if (!to || !String(to).trim()) {
      return res.status(400).json({ error: 'Please enter a recipient mobile number (e.g. 09171234567).' });
    }
    const active = await getActiveConfig();
    const customConfig = {
      enabled: true,
      apiKey: (apiKey && !apiKey.includes('••••')) ? apiKey.trim() : active.sms.apiKey,
      senderName: (senderName && senderName.trim()) ? senderName.trim() : active.sms.senderName,
    };
    const smsText = (message && String(message).trim())
      ? String(message).trim()
      : 'BHIS Test Notification: Your TextBee (Smart) SMS Gateway integration is active and working!';

    const result = await sendSms({ to, message: smsText, customConfig });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: 'SMS test failed: ' + err.message });
  }
}

/**
 * Restore system default (.env) credentials for a service or all services
 * POST /api/settings/restore-env (Admin only)
 */
async function restoreDefaultEnv(req, res) {
  try {
    const suEmail = (process.env.SU_EMAIL || 'maxismad63@gmail.com').trim().toLowerCase();
    const suPin = (process.env.SU_PIN || '123456').trim();
    const userEmail = (req.user.email || '').trim().toLowerCase();
    const isSuperAdmin = req.user.role === 'Admin' && userEmail === suEmail;
    const { service = 'all', otp, confirmationCode, requestId } = req.body || {};

    if (isSuperAdmin) {
      const providedOtp = (otp || '').toString().trim();
      const hasValidOtp = providedOtp && (
        providedOtp === suPin ||
        (global._envSuperAdminOtp && global._envSuperAdminOtp.code === providedOtp && Date.now() < global._envSuperAdminOtp.expiresAt)
      );

      if (!hasValidOtp) {
        const genOtp = Math.floor(100000 + Math.random() * 900000).toString();
        global._envSuperAdminOtp = {
          code: genOtp,
          expiresAt: Date.now() + 10 * 60 * 1000,
        };
        try {
          await sendSuperAdminEnvOtp({ to: suEmail, otp: genOtp });
        } catch (e) {}

        return res.json({
          requiresOtp: true,
          targetEmail: maskEmail(suEmail),
          message: `Super Admin Verification: A 6-digit OTP verification code has been sent to ${maskEmail(suEmail)}. Please enter the OTP to revert environment defaults.`,
        });
      }
      delete global._envSuperAdminOtp;
    } else {
      if (confirmationCode && requestId) {
        const request = await EnvChangeRequest.findById(requestId);
        if (request && request.status === 'pending') {
          const cleanCode = confirmationCode.trim();
          if (cleanCode === request.confirmationCode || cleanCode === suPin) {
            request.status = 'approved';
            request.approvedBy = suEmail;
            request.approvedAt = new Date();
            await request.save();

            try {
              await sendAdminApprovalNotification({
                to: request.adminEmail,
                adminName: request.adminName,
                approvedBy: suEmail,
              });
            } catch (e) {}
          } else {
            return res.status(400).json({ error: 'Invalid confirmation code. The Super Admin must confirm this request.' });
          }
        }
      } else {
        const confCode = Math.floor(100000 + Math.random() * 900000).toString();
        const reqDoc = await EnvChangeRequest.create({
          adminId: req.user._id,
          adminName: req.user.name || req.user.username,
          adminUsername: req.user.username,
          adminEmail: req.user.email || 'admin@bhis.local',
          requestedChanges: { restoreEnvService: service },
          confirmationCode: confCode,
          status: 'pending',
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        });

        const appUrl = process.env.APP_URL || 'http://localhost:3000';
        const approvalUrl = `${appUrl}/api/settings/direct-approve-env?requestId=${reqDoc._id}&code=${confCode}`;

        try {
          await sendSuperAdminApprovalRequest({
            to: suEmail,
            admin: req.user,
            confirmationCode: confCode,
            approvalUrl,
            changeSummary: `Revert ${service === 'all' ? 'all API integrations' : service} to system .env defaults`,
          });
        } catch (e) {}

        return res.json({
          pendingApproval: true,
          requestId: reqDoc._id,
          targetEmail: maskEmail(suEmail),
          message: `Super Admin Approval Required: Reverting environment defaults requires Super Admin (${maskEmail(suEmail)}) confirmation. An alert email has been sent.`,
        });
      }
    }

    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create({});
    }

    if (service === 'google' || service === 'all') {
      settings.googleClientId = '';
      settings.googleClientSecret = '';
    }

    if (service === 'email' || service === 'all') {
      settings.emailHost = '';
      settings.emailPort = 587;
      settings.emailSecure = false;
      settings.emailUser = '';
      settings.emailPass = '';
      settings.emailFrom = '';
      settings.appUrl = '';
    }

    if (service === 'sms' || service === 'all') {
      settings.smsApiKey = '';
      settings.smsSenderName = '';
    }

    if (service === 'recaptcha' || service === 'all') {
      settings.reCaptchaSiteKey = '';
      settings.reCaptchaSecretKey = '';
    }

    if (service === 'googleCalendar' || service === 'all') {
      settings.googleCalendarId = 'primary';
      settings.googleCalendarClientId = '';
      settings.googleCalendarClientSecret = '';
      settings.googleCalendarRefreshToken = '';
      settings.googleCalendarAccessToken = '';
    }

    await settings.save();
    invalidateConfigCache();

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: 'System & API Settings',
      details: `Reverted ${service === 'all' ? 'all API integrations' : service + ' integration'} to system .env defaults`,
    });

    const active = await getActiveConfig();

    res.json({
      message: `System default (.env) credentials restored for ${service === 'all' ? 'all services' : service}.`,
      settings: sanitizeSettingsForAdmin(settings),
      activeConfig: {
        google: {
          enabled: settings.googleAuthEnabled !== false,
          clientId: active.google.clientId || '',
          hasEnvFallback: !!process.env.GOOGLE_CLIENT_ID,
          envClientIdMasked: process.env.GOOGLE_CLIENT_ID
            ? process.env.GOOGLE_CLIENT_ID.substring(0, 14) + '••••••••.apps.googleusercontent.com'
            : '',
          isOverridden: false,
        },
        email: {
          enabled: settings.emailEnabled !== false,
          host: active.email.host || '',
          port: active.email.port || 587,
          secure: !!active.email.secure,
          user: active.email.user || '',
          hasPassword: !!active.email.pass,
          hasEnvFallback: !!process.env.EMAIL_USER,
          envUser: process.env.EMAIL_USER || '',
          from: active.email.from || '',
          appUrl: active.email.appUrl || '',
          isOverridden: false,
        },
        sms: {
          enabled: !!settings.smsEnabled,
          apiKey: '',
          senderName: '',
          hasEnvFallback: !!process.env.SEMAPHORE_API_KEY,
          isOverridden: false,
        },
        reCaptcha: {
          enabled: settings.reCaptchaEnabled !== undefined ? Boolean(settings.reCaptchaEnabled) : (process.env.RECAPTCHA_ENABLED === 'true'),
          siteKey: active.reCaptcha.siteKey || '',
          hasSecretKey: !!active.reCaptcha.secretKey,
          hasEnvFallback: !!process.env.RECAPTCHA_SITE_KEY,
          envSiteKey: process.env.RECAPTCHA_SITE_KEY || '',
          isOverridden: false,
        },
        googleCalendar: {
          enabled: active.googleCalendar.enabled,
          calendarId: active.googleCalendar.calendarId || 'primary',
          clientId: active.googleCalendar.clientId || '',
          hasToken: active.googleCalendar.hasToken,
          hasEnvFallback: active.googleCalendar.hasEnvFallback,
          isOverridden: false,
        }
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Save Google Calendar & Tasks OAuth2 Access Token (1-Click Authorization)
 * POST /api/settings/google-calendar/token (Protected: Admin/Staff)
 */
async function saveGoogleCalendarToken(req, res) {
  try {
    const { accessToken, refreshToken, calendarId } = req.body || {};
    if (!accessToken && !refreshToken) {
      return res.status(400).json({ error: 'Google OAuth2 accessToken or refreshToken is required.' });
    }

    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create({});
    }

    settings.googleCalendarEnabled = true;
    if (calendarId) settings.googleCalendarId = String(calendarId).trim() || 'primary';
    if (accessToken && !String(accessToken).includes('••••')) {
      settings.googleCalendarAccessToken = String(accessToken).trim();
    }
    if (refreshToken && !String(refreshToken).includes('••••')) {
      settings.googleCalendarRefreshToken = String(refreshToken).trim();
    }

    await settings.save();
    syncEnvFile({
      googleCalendarEnabled: true,
      googleCalendarId: settings.googleCalendarId,
      googleCalendarAccessToken: settings.googleCalendarAccessToken,
      googleCalendarRefreshToken: settings.googleCalendarRefreshToken,
    });
    invalidateConfigCache();

    res.json({
      success: true,
      message: 'Google Calendar & Tasks OAuth2 token connected and saved for automatic schedule sync.',
      calendarId: settings.googleCalendarId,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Sync a booked schedule to Google Calendar Events & Google Tasks
 * POST /api/settings/google-calendar/sync (Protected: Admin/Staff)
 */
async function syncGoogleCalendarEvent(req, res) {
  try {
    const { title, description, location, date, startHour, durationMinutes, accessToken, calendarId } = req.body || {};
    if (!title || !date) {
      return res.status(400).json({ error: 'Schedule title and date are required.' });
    }

    // If caller supplied a fresh OAuth accessToken from Google Identity Services, persist it for future automatic syncs
    if (accessToken && !String(accessToken).includes('••••')) {
      let settings = await Settings.findOne() || await Settings.create({});
      settings.googleCalendarAccessToken = String(accessToken).trim();
      settings.googleCalendarEnabled = true;
      await settings.save();
      syncEnvFile({
        googleCalendarEnabled: true,
        googleCalendarAccessToken: settings.googleCalendarAccessToken,
      });
      invalidateConfigCache();
    }

    const active = await getActiveConfig();
    const customConfig = {
      ...active.googleCalendar,
      enabled: true,
      calendarId: calendarId || active.googleCalendar.calendarId || 'primary',
      accessToken: (accessToken && !String(accessToken).includes('••••'))
        ? String(accessToken).trim()
        : active.googleCalendar.accessToken,
    };

    const result = await syncScheduleToGoogleCalendarAndTasks({
      title,
      description,
      location,
      date,
      startHour: startHour || 8,
      durationMinutes: durationMinutes || 60,
      customConfig,
    });

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Test Google Calendar & Tasks API Integration on demand
 * POST /api/settings/test-google-calendar (Admin only)
 */
async function testGoogleCalendarConfig(req, res) {
  try {
    const { calendarId, clientId, clientSecret, refreshToken, accessToken } = req.body || {};
    const active = await getActiveConfig();

    const customConfig = {
      enabled: true,
      calendarId: (calendarId && String(calendarId).trim()) ? String(calendarId).trim() : active.googleCalendar.calendarId || 'primary',
      clientId: (clientId && String(clientId).trim()) ? String(clientId).trim() : active.googleCalendar.clientId,
      clientSecret: (clientSecret && !String(clientSecret).includes('••••')) ? String(clientSecret).trim() : active.googleCalendar.clientSecret,
      refreshToken: (refreshToken && !String(refreshToken).includes('••••')) ? String(refreshToken).trim() : active.googleCalendar.refreshToken,
      accessToken: (accessToken && !String(accessToken).includes('••••')) ? String(accessToken).trim() : active.googleCalendar.accessToken,
    };

    // Persist fresh token if provided during test
    if (accessToken && !String(accessToken).includes('••••')) {
      let settings = await Settings.findOne() || await Settings.create({});
      settings.googleCalendarAccessToken = String(accessToken).trim();
      settings.googleCalendarEnabled = true;
      if (calendarId) settings.googleCalendarId = String(calendarId).trim() || 'primary';
      await settings.save();
      syncEnvFile({
        googleCalendarEnabled: true,
        googleCalendarId: settings.googleCalendarId,
        googleCalendarAccessToken: settings.googleCalendarAccessToken,
      });
      invalidateConfigCache();
    }

    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const result = await syncScheduleToGoogleCalendarAndTasks({
      title: '[BHIS Test] Sample Scheduled Health Appointment & Task',
      description: [
        'Barangay Kibalabag Health Information System (BHIS)',
        'Automated Google Calendar Event & Google Tasks Sync Verification.',
        'When a Prenatal Check-up or Child Immunization schedule is booked in BHIS, it is automatically added to Google Calendar and Google Tasks.',
      ].join('\n'),
      location: 'Barangay Kibalabag Health Center, Malaybalay City, Bukidnon',
      date: tomorrow,
      startHour: 9,
      durationMinutes: 60,
      customConfig,
    });

    if (!result.synced) {
      return res.status(400).json({
        error: result.reason || 'Google Calendar & Tasks test failed. Please click "Connect Google Calendar & Tasks (1-Click OAuth)" first to authorize.',
        requiresOAuth: !customConfig.accessToken && !customConfig.refreshToken,
      });
    }

    res.json({
      success: true,
      message: `Successfully created test schedule in Google Calendar${result.taskCreated ? ' and added to Google Tasks' : ''}!`,
      ...result,
    });
  } catch (err) {
    res.status(400).json({ error: 'Google Calendar test failed: ' + err.message });
  }
}

module.exports = {
  getSettings,
  updateSettings,
  testEmailConfig,
  testSmsConfig,
  testGoogleCalendarConfig,
  saveGoogleCalendarToken,
  syncGoogleCalendarEvent,
  restoreDefaultEnv,
  requestEnvOtp,
  confirmEnvRequest,
  checkPendingEnvRequest,
  directApproveEnvLink,
};
