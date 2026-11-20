'use strict';
const fs = require('fs');
const path = require('path');
const Settings = require('../models/Settings');
const Prenatal = require('../models/PrenatalPatient');
const Child = require('../models/Child');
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
const { syncScheduleToGoogleCalendarAndTasks, cleanupTestCalendarAndTasks } = require('../utils/googleCalendar');
const { uploadFileToDrive, testDriveConnection, backupDatabaseToDrive, cleanupTestDriveFiles } = require('../utils/googleDrive');
const { assertTimestampWriteAllowed, commitWriteTimestamp } = require('../utils/timestampConcurrency');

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
  if (s.googleDriveClientSecret) s.googleDriveClientSecret = '••••••••';
  if (s.googleDriveRefreshToken) s.googleDriveRefreshToken = '••••••••';
  if (s.googleDriveAccessToken) s.googleDriveAccessToken = '••••••••';
  return s;
}

const HARDCODED_API_DEFAULTS = {
  googleClientId: '900334273513-ck7ev43fc2fpk44v5g6q2kkffnse785e.apps.googleusercontent.com',
  emailEnabled: true,
  emailHost: 'smtp.gmail.com',
  emailPort: 587,
  emailSecure: false,
  emailUser: 'maxismad63@gmail.com',
  emailPass: 'xwwipmejiqcyafyi',
  emailFrom: 'BHIS System <maxismad63@gmail.com>',
  appUrl: 'http://localhost:3000',
  reCaptchaEnabled: true,
  reCaptchaSiteKey: '6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI',
  reCaptchaSecretKey: '6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe',
  smsEnabled: false,
  smsApiKey: 'txb_1Lm23m6cm92wsoBsuYqTNVk2WEiT4hsY',
  smsSenderName: '6af286411d68a35498679acf',
  smsSimSubscriptionId: 2,
  googleCalendarEnabled: true,
  googleCalendarId: 'primary',
  googleCalendarClientId: '900334273513-ck7ev43fc2fpk44v5g6q2kkffnse785e.apps.googleusercontent.com',
};

/**
 * Writes a map of KEY -> value directly into backend/.env and process.env
 */
function writeEnvVars(envMap) {
  for (const [key, val] of Object.entries(envMap)) {
    if (val === undefined || val === null) continue;
    process.env[key] = String(val);
  }

  // Vercel serverless filesystem is read-only; skip writing .env on disk in Vercel
  if (process.env.VERCEL) return;

  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  let content = fs.readFileSync(envPath, 'utf8');

  for (const [key, val] of Object.entries(envMap)) {
    if (val === undefined || val === null) continue;
    const strVal = String(val);
    const regex = new RegExp(`^${key}=.*$`, 'm');
    if (regex.test(content)) {
      content = content.replace(regex, `${key}=${strVal}`);
    } else {
      content += `\n${key}=${strVal}`;
    }
  }

  fs.writeFileSync(envPath, content, 'utf8');
}

/**
 * Synchronizes updated environment variables directly to backend/.env file and process.env
 */
function syncEnvFile(body) {
  try {
    const envMap = {};
    if (body.googleClientId && body.googleClientId.trim()) envMap['GOOGLE_CLIENT_ID'] = body.googleClientId.trim();
    if (body.emailEnabled !== undefined) envMap['EMAIL_ENABLED'] = Boolean(body.emailEnabled);
    if (body.emailHost && body.emailHost.trim()) envMap['EMAIL_HOST'] = body.emailHost.trim();
    if (body.emailPort !== undefined && body.emailPort !== '') envMap['EMAIL_PORT'] = body.emailPort;
    if (body.emailSecure !== undefined) envMap['EMAIL_SECURE'] = Boolean(body.emailSecure);
    if (body.emailUser && body.emailUser.trim()) envMap['EMAIL_USER'] = body.emailUser.trim();
    if (body.emailPass && body.emailPass.trim() && !body.emailPass.includes('••••')) envMap['EMAIL_PASS'] = body.emailPass.trim();
    if (body.emailFrom && body.emailFrom.trim()) envMap['EMAIL_FROM'] = body.emailFrom.trim();
    if (body.appUrl && body.appUrl.trim()) envMap['APP_URL'] = body.appUrl.trim();
    if (body.reCaptchaEnabled !== undefined) envMap['RECAPTCHA_ENABLED'] = Boolean(body.reCaptchaEnabled);
    if (body.reCaptchaSiteKey && body.reCaptchaSiteKey.trim()) envMap['RECAPTCHA_SITE_KEY'] = body.reCaptchaSiteKey.trim();
    if (body.reCaptchaSecretKey && body.reCaptchaSecretKey.trim() && !body.reCaptchaSecretKey.includes('••••')) envMap['RECAPTCHA_SECRET_KEY'] = body.reCaptchaSecretKey.trim();
    if (body.smsEnabled !== undefined) envMap['SMS_ENABLED'] = Boolean(body.smsEnabled);
    if (body.smsApiKey && body.smsApiKey.trim() && !body.smsApiKey.includes('••••')) {
      envMap['SEMAPHORE_API_KEY'] = body.smsApiKey.trim();
      envMap['TEXTBEE_API_KEY'] = body.smsApiKey.trim();
    }
    if (body.smsSenderName && body.smsSenderName.trim()) {
      envMap['SEMAPHORE_SENDER_NAME'] = body.smsSenderName.trim();
      envMap['TEXTBEE_DEVICE_ID'] = body.smsSenderName.trim();
    }
    if (body.smsSimSubscriptionId !== undefined && body.smsSimSubscriptionId !== '') {
      envMap['TEXTBEE_SIM_SUBSCRIPTION_ID'] = Number(body.smsSimSubscriptionId);
    }
    if (body.googleCalendarEnabled !== undefined) envMap['GOOGLE_CALENDAR_ENABLED'] = Boolean(body.googleCalendarEnabled);
    if (body.googleCalendarId && body.googleCalendarId.trim()) envMap['GOOGLE_CALENDAR_ID'] = body.googleCalendarId.trim();
    if (body.googleCalendarClientId && body.googleCalendarClientId.trim()) envMap['GOOGLE_CALENDAR_CLIENT_ID'] = body.googleCalendarClientId.trim();
    if (body.googleCalendarClientSecret && body.googleCalendarClientSecret.trim() && !body.googleCalendarClientSecret.includes('••••')) {
      envMap['GOOGLE_CALENDAR_CLIENT_SECRET'] = body.googleCalendarClientSecret.trim();
    }
    if (body.googleCalendarRefreshToken && body.googleCalendarRefreshToken.trim() && !body.googleCalendarRefreshToken.includes('••••')) {
      envMap['GOOGLE_CALENDAR_REFRESH_TOKEN'] = body.googleCalendarRefreshToken.trim();
    }
    if (body.googleCalendarAccessToken && body.googleCalendarAccessToken.trim() && !body.googleCalendarAccessToken.includes('••••')) {
      envMap['GOOGLE_CALENDAR_ACCESS_TOKEN'] = body.googleCalendarAccessToken.trim();
    }

    writeEnvVars(envMap);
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
  if (body.facilityLogo !== undefined) {
    const logo = String(body.facilityLogo || '').trim();
    if (!logo || logo.startsWith('data:image/') || logo.startsWith('http://') || logo.startsWith('https://') || logo.startsWith('assets/') || logo.startsWith('/assets/')) {
      if (logo.length <= 1.5 * 1024 * 1024) {
        settings.facilityLogo = logo;
      }
    }
  }

  // 2. Google OAuth Integration
  if (body.googleAuthEnabled !== undefined) settings.googleAuthEnabled = Boolean(body.googleAuthEnabled);
  if (body.googleClientId !== undefined) settings.googleClientId = body.googleClientId.trim();
  if (body.googleClientSecret !== undefined && !String(body.googleClientSecret).includes('••••')) {
    settings.googleClientSecret = body.googleClientSecret.trim();
  }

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
  if (body.smsSimSubscriptionId !== undefined) {
    const subId = Number(body.smsSimSubscriptionId);
    if (!isNaN(subId)) settings.smsSimSubscriptionId = subId;
  }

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

  // 7. Google Drive Cloud Backup & Archiving Integration
  if (body.googleDriveEnabled !== undefined) settings.googleDriveEnabled = Boolean(body.googleDriveEnabled);
  if (body.googleDriveFolderId !== undefined) settings.googleDriveFolderId = body.googleDriveFolderId.trim();
  if (body.googleDriveClientId !== undefined) settings.googleDriveClientId = body.googleDriveClientId.trim();
  if (body.googleDriveClientSecret !== undefined && !body.googleDriveClientSecret.includes('••••')) {
    settings.googleDriveClientSecret = body.googleDriveClientSecret.trim();
  }
  if (body.googleDriveRefreshToken !== undefined && !body.googleDriveRefreshToken.includes('••••')) {
    settings.googleDriveRefreshToken = body.googleDriveRefreshToken.trim();
  }
  if (body.googleDriveAccessToken !== undefined && !body.googleDriveAccessToken.includes('••••')) {
    settings.googleDriveAccessToken = body.googleDriveAccessToken.trim();
  }

  // 8. Google Maps & Public Facility Location Embed API
  if (body.facilityMapEnabled !== undefined) settings.facilityMapEnabled = Boolean(body.facilityMapEnabled);
  if (body.facilityMapEmbedUrl !== undefined) settings.facilityMapEmbedUrl = body.facilityMapEmbedUrl.trim();
  if (body.facilityMapTitle !== undefined) settings.facilityMapTitle = body.facilityMapTitle.trim();
  if (body.facilityMapDirections !== undefined) settings.facilityMapDirections = body.facilityMapDirections.trim();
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
            apiKey: settings.smsApiKey ? '••••••••' : '',
            hasApiKey: !!(settings.smsApiKey || process.env.TEXTBEE_API_KEY || process.env.SEMAPHORE_API_KEY),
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
          googleDrive: {
            enabled: activeConfig.googleDrive.enabled,
            folderId: activeConfig.googleDrive.folderId || '',
            hasToken: activeConfig.googleDrive.hasToken,
          },
          security: {
            suEmail: (process.env.SU_EMAIL || 'maxismad63@gmail.com').trim().toLowerCase(),
            isCurrentUserSuperAdmin: await (async () => {
              if (!req.user) return false;
              const su = (process.env.SU_EMAIL || 'maxismad63@gmail.com').trim().toLowerCase();
              let email = (req.user.email || '').trim().toLowerCase();
              if (!email && (req.user.id || req.user._id)) {
                const User = require('../models/User');
                const uDoc = await User.findById(req.user.id || req.user._id).select('email role').lean().catch(() => null);
                if (uDoc && uDoc.email) email = uDoc.email.trim().toLowerCase();
              }
              return req.user.role === 'Admin' && email === su;
            })(),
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
          facilityLogo: settings.facilityLogo || '',
          googleAuthEnabled: activeConfig.google.enabled,
          emailEnabled: activeConfig.email.enabled,
          smsEnabled: activeConfig.sms.enabled,
          reCaptchaEnabled: activeConfig.reCaptcha.enabled,
          reCaptchaSiteKey: activeConfig.reCaptcha.enabled ? (activeConfig.reCaptcha.siteKey || '') : '',
          googleCalendarEnabled: activeConfig.googleCalendar.enabled,
          googleCalendarId: activeConfig.googleCalendar.calendarId || 'primary',
          googleCalendarClientId: activeConfig.googleCalendar.clientId || activeConfig.google.clientId || '',
          googleCalendarHasToken: activeConfig.googleCalendar.hasToken,
          facilityMapEnabled: activeConfig.facilityMap.enabled,
          facilityMapEmbedUrl: activeConfig.facilityMap.embedUrl,
          facilityMapTitle: activeConfig.facilityMap.title,
          facilityMapDirections: activeConfig.facilityMap.directions,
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
 * Verify Super Admin PIN before entering API & Cloud Integrations tab
 * POST /api/settings/verify-api-pin (Admin only)
 */
async function verifyApiPin(req, res) {
  try {
    const { pin } = req.body || {};
    const suPin = (process.env.SU_PIN || 'BHIS-MASTER-D8422-D403').trim().toUpperCase();
    const entered = String(pin || '').trim().toUpperCase();
    const { isSuperAdmin, getExpectedMasterCode } = require('../utils/permissions');
    const matchesMaster = isSuperAdmin(req.user) && entered === getExpectedMasterCode(req.user);
    if (!entered || (entered !== suPin && !matchesMaster)) {
      return res.status(403).json({ error: 'Invalid Super Admin PIN. Access to API & Cloud Integrations denied.' });
    }
    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: 'System Settings: API & Cloud Integrations',
      details: 'Unlocked API & Cloud Integrations tab using Super Admin PIN',
    }).catch(() => {});
    return res.json({ verified: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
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
    await assertTimestampWriteAllowed(Settings, settings._id, req.user, body.expectedWriteTS);

    // Validate API tokens / credentials before saving
    if (body.googleClientId && String(body.googleClientId).trim() && !String(body.googleClientId).trim().endsWith('.apps.googleusercontent.com')) {
      return res.status(400).json({ error: 'Invalid Google OAuth Client ID format (must end with .apps.googleusercontent.com).' });
    }
    const tokenFields = ['googleCalendarAccessToken', 'googleDriveAccessToken'];
    for (const tf of tokenFields) {
      if (body[tf] && String(body[tf]).trim() && !String(body[tf]).includes('••••')) {
        try {
          const vRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(String(body[tf]).trim())}`);
          if (!vRes.ok) {
            return res.status(400).json({ error: `Invalid or expired API token for ${tf}. Please re-authorize before saving.` });
          }
        } catch (vErr) {
          return res.status(400).json({ error: `Unable to validate API token (${tf}): ${vErr.message}` });
        }
      }
    }

    const hasEnvChanges = [
      'googleAuthEnabled', 'googleClientId', 'googleClientSecret',
      'emailEnabled', 'emailHost', 'emailPort', 'emailSecure', 'emailUser', 'emailPass', 'emailFrom', 'appUrl',
      'smsEnabled', 'smsApiKey', 'smsSenderName',
      'reCaptchaEnabled', 'reCaptchaSiteKey', 'reCaptchaSecretKey',
      'googleCalendarEnabled', 'googleCalendarId', 'googleCalendarClientId', 'googleCalendarClientSecret', 'googleCalendarRefreshToken', 'googleCalendarAccessToken',
      'googleDriveEnabled', 'googleDriveFolderId'
    ].some(k => body[k] !== undefined);

    if (hasEnvChanges) {
      const suEmail = (process.env.SU_EMAIL || 'maxismad63@gmail.com').trim().toLowerCase();
      const suPin = (process.env.SU_PIN || 'BHIS-MASTER-D8422-D403').trim();
      const userEmail = (req.user.email || '').trim().toLowerCase();
      const isSuperAdmin = req.user.role === 'Admin' && userEmail === suEmail;

      if (isSuperAdmin) {
        // Super Admin: direct modification permitted without OTP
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

          let emailSent = true;
          let emailError = '';
          try {
            await sendSuperAdminApprovalRequest({
              to: suEmail,
              admin: req.user,
              confirmationCode,
              approvalUrl,
              changeSummary,
            });
          } catch (e) {
            emailSent = false;
            emailError = e.message || 'SMTP delivery failed';
            console.warn('sendSuperAdminApprovalRequest error:', e.message);
          }

          return res.json({
            pendingApproval: true,
            requestId: reqDoc._id,
            targetEmail: maskEmail(suEmail),
            emailSent,
            emailError: emailSent ? undefined : emailError,
            message: emailSent
              ? `Super Admin Approval Required: Only the Super Admin (${maskEmail(suEmail)}) can authorize environment variable changes. An alert email containing the confirmation code has been sent to ${maskEmail(suEmail)}. You will be notified via email once approved.`
              : `Super Admin Approval Required: Request was created, but the email to ${maskEmail(suEmail)} failed to send (${emailError}). Check SMTP credentials or enter the Super Admin Master PIN.`,
          });
        }
      }
    }

    // Apply settings changes
    applySettingsBody(settings, body);
    await settings.save();
    await commitWriteTimestamp(Settings, settings._id, req.user);
    if (hasEnvChanges) {
      syncEnvFile(body);
      // Always notify Super Admin / IT Specialist when API & Cloud Integration settings are modified
      try {
        const suEmail = (process.env.SU_EMAIL || 'maxismad63@gmail.com').trim().toLowerCase();
        const User = require('../models/User');
        const itAdmins = await User.find({ role: 'Admin', profession: 'IT Specialist', status: 'Active' }).select('email').lean();
        const recipients = Array.from(new Set([suEmail, ...itAdmins.map(u => (u.email || '').trim().toLowerCase()).filter(Boolean)]));
        const changeSummary = summarizeChanges(body);
        const summaryText = Array.isArray(changeSummary) ? changeSummary.join('\n') : (changeSummary || 'Configuration updated.');
        const mailer = await require('../utils/mailer').getMailer();
        if (mailer && mailer.transport && recipients.length) {
          await mailer.transport.sendMail({
            from: process.env.EMAIL_FROM || `BHIS System <${suEmail}>`,
            to: recipients.join(','),
            subject: '[BHIS Security Alert] API & Cloud Integration Settings Modified',
            text: `API & Cloud Integration settings were modified by ${req.user.name || req.user.username} (${req.user.email || req.user.username}).\n\nChanges:\n${summaryText}`,
          }).catch(() => {});
        }
      } catch (notifyErr) {
        console.warn('IT/Super Admin notification error:', notifyErr.message);
      }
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
          apiKey: settings.smsApiKey ? '••••••••' : '',
          hasApiKey: !!settings.smsApiKey,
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
        },
        facilityMap: {
          enabled: settings.facilityMapEnabled !== false,
          embedUrl: settings.facilityMapEmbedUrl || '',
          title: settings.facilityMapTitle || '',
          directions: settings.facilityMapDirections || '',
        }
      }
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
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
    const suPin = (process.env.SU_PIN || 'BHIS-MASTER-D8422-D403').trim();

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
    const suPin = (process.env.SU_PIN || 'BHIS-MASTER-D8422-D403').trim();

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
    await commitWriteTimestamp(Settings, settings._id, req.user);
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

    return res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Environment Changes Approved — BHIS</title>
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Outfit:wght@700;800&display=swap" rel="stylesheet">
        <style>
          body { margin:0; padding:0; background:#f8fafc; font-family:'Plus Jakarta Sans',sans-serif; color:#0f172a; display:flex; align-items:center; justify-content:center; min-height:100vh; }
          .card { background:#ffffff; border:1px solid #e2e8f0; border-radius:18px; padding:36px; max-width:480px; width:90%; text-align:center; box-shadow:0 12px 32px rgba(14,56,44,0.08); }
          .icon { width:72px; height:72px; border-radius:50%; background:#f0fdf4; color:#15803d; display:inline-flex; align-items:center; justify-content:center; font-size:36px; margin-bottom:18px; border:2px solid #bbf7d0; }
          h1 { font-family:'Outfit',sans-serif; font-size:24px; font-weight:800; color:#0e382c; margin:0 0 8px; }
          p { font-size:14px; color:#64748b; line-height:1.6; margin:0 0 22px; }
          .btn { display:inline-block; padding:12px 28px; background:#0e382c; color:#ffffff; text-decoration:none; border-radius:10px; font-weight:700; font-size:14px; transition:0.2s; }
          .btn:hover { background:#165b47; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="icon">✓</div>
          <h1>Environment Changes Confirmed!</h1>
          <p>The system settings and API environment variables requested by <strong>@${request.adminUsername}</strong> have been confirmed and successfully applied to the system.</p>
          <a class="btn" href="${appUrl}/admin-settings?envApproved=1&req=${requestId}">Return to Admin Portal</a>
        </div>
      </body>
      </html>
    `);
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
    const { to, message, apiKey, senderName, simSubscriptionId } = req.body || {};
    if (!to || !String(to).trim()) {
      return res.status(400).json({ error: 'Please enter a recipient mobile number (e.g. 09171234567).' });
    }
    const active = await getActiveConfig();
    const customConfig = {
      enabled: true,
      apiKey: (apiKey && !apiKey.includes('••••')) ? apiKey.trim() : active.sms.apiKey,
      senderName: (senderName && senderName.trim()) ? senderName.trim() : active.sms.senderName,
      simSubscriptionId: (simSubscriptionId !== undefined && simSubscriptionId !== null && simSubscriptionId !== '')
        ? Number(simSubscriptionId)
        : (active.sms.simSubscriptionId || 2),
    };
    const smsText = (message && String(message).trim())
      ? String(message).trim()
      : 'BHIS Sample Notification: Hello from Barangay Kibalabag Health Information System! Your TextBee (Smart) SMS Gateway is active and working.';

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
    const suPin = (process.env.SU_PIN || 'BHIS-MASTER-D8422-D403').trim();
    const userEmail = (req.user.email || '').trim().toLowerCase();
    const isSuperAdmin = req.user.role === 'Admin' && userEmail === suEmail;
    const { service = 'all', otp, confirmationCode, requestId } = req.body || {};

    if (isSuperAdmin) {
      // Super Admin: direct restore permitted without OTP
      delete global._envSuperAdminOtp;
    } else {
      if (confirmationCode && requestId) {
        const request = await EnvChangeRequest.findById(requestId);
        if (!request || request.status !== 'pending') {
          return res.status(400).json({ error: 'Approval request not found or already processed.' });
        }
        if (request.expiresAt && new Date(request.expiresAt) < new Date()) {
          return res.status(410).json({ error: 'Approval request has expired. Please submit a new restore request.' });
        }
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
        } catch (e) {
          console.warn('sendSuperAdminApprovalRequest error:', e.message);
        }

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

    const revertPayload = {};

    if (service === 'google' || service === 'all') {
      settings.googleAuthEnabled = true;
      settings.googleClientId = '';
      settings.googleClientSecret = '';
      revertPayload.googleClientId = HARDCODED_API_DEFAULTS.googleClientId;
    }

    if (service === 'email' || service === 'all') {
      settings.emailEnabled = HARDCODED_API_DEFAULTS.emailEnabled;
      settings.emailHost = '';
      settings.emailPort = HARDCODED_API_DEFAULTS.emailPort;
      settings.emailSecure = HARDCODED_API_DEFAULTS.emailSecure;
      settings.emailUser = '';
      settings.emailPass = '';
      settings.emailFrom = '';
      settings.appUrl = '';
      Object.assign(revertPayload, {
        emailEnabled: HARDCODED_API_DEFAULTS.emailEnabled,
        emailHost: HARDCODED_API_DEFAULTS.emailHost,
        emailPort: HARDCODED_API_DEFAULTS.emailPort,
        emailSecure: HARDCODED_API_DEFAULTS.emailSecure,
        emailUser: HARDCODED_API_DEFAULTS.emailUser,
        emailPass: HARDCODED_API_DEFAULTS.emailPass,
        emailFrom: HARDCODED_API_DEFAULTS.emailFrom,
        appUrl: HARDCODED_API_DEFAULTS.appUrl,
      });
    }

    if (service === 'sms' || service === 'all') {
      settings.smsEnabled = HARDCODED_API_DEFAULTS.smsEnabled;
      settings.smsApiKey = '';
      settings.smsSenderName = '';
      settings.smsSimSubscriptionId = HARDCODED_API_DEFAULTS.smsSimSubscriptionId;
      Object.assign(revertPayload, {
        smsEnabled: HARDCODED_API_DEFAULTS.smsEnabled,
        smsApiKey: HARDCODED_API_DEFAULTS.smsApiKey,
        smsSenderName: HARDCODED_API_DEFAULTS.smsSenderName,
        smsSimSubscriptionId: HARDCODED_API_DEFAULTS.smsSimSubscriptionId,
      });
    }

    if (service === 'recaptcha' || service === 'all') {
      settings.reCaptchaEnabled = HARDCODED_API_DEFAULTS.reCaptchaEnabled;
      settings.reCaptchaSiteKey = '';
      settings.reCaptchaSecretKey = '';
      Object.assign(revertPayload, {
        reCaptchaEnabled: HARDCODED_API_DEFAULTS.reCaptchaEnabled,
        reCaptchaSiteKey: HARDCODED_API_DEFAULTS.reCaptchaSiteKey,
        reCaptchaSecretKey: HARDCODED_API_DEFAULTS.reCaptchaSecretKey,
      });
    }

    if (service === 'googleCalendar' || service === 'all') {
      settings.googleCalendarEnabled = HARDCODED_API_DEFAULTS.googleCalendarEnabled;
      settings.googleCalendarId = HARDCODED_API_DEFAULTS.googleCalendarId;
      settings.googleCalendarClientId = '';
      settings.googleCalendarClientSecret = '';
      settings.googleCalendarRefreshToken = '';
      settings.googleCalendarAccessToken = '';
      Object.assign(revertPayload, {
        googleCalendarEnabled: HARDCODED_API_DEFAULTS.googleCalendarEnabled,
        googleCalendarId: HARDCODED_API_DEFAULTS.googleCalendarId,
        googleCalendarClientId: HARDCODED_API_DEFAULTS.googleCalendarClientId,
      });
    }

    if (service === 'googleDrive' || service === 'all') {
      settings.googleDriveEnabled = false;
      settings.googleDriveFolderId = '';
      settings.googleDriveClientId = '';
      settings.googleDriveClientSecret = '';
      settings.googleDriveRefreshToken = '';
      settings.googleDriveAccessToken = '';
    }

    syncEnvFile(revertPayload);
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

    if (!result.synced && !result.success) {
      return res.status(400).json({
        error: result.reason || 'Google Calendar & Tasks test failed. Please click "Connect Google Calendar & Tasks (1-Click OAuth)" or configure Gmail SMTP.',
        requiresOAuth: !customConfig.accessToken && !customConfig.refreshToken,
      });
    }

    res.json({
      success: true,
      message: result.message || `Successfully created test schedule in Google Calendar${result.taskCreated ? ' and added to Google Tasks' : ''}!`,
      ...result,
    });
  } catch (err) {
    res.status(400).json({ error: 'Google Calendar test failed: ' + err.message });
  }
}

/**
 * Test Google Drive Connection & Upload Verification File
 * POST /api/settings/test-google-drive (Admin only)
 */
async function testGoogleDriveConfig(req, res) {
  try {
    const { folderId, clientId, clientSecret, refreshToken, accessToken } = req.body || {};
    const active = await getActiveConfig();

    const customConfig = {
      enabled: true,
      folderId: (folderId && String(folderId).trim()) ? String(folderId).trim() : (active.googleDrive.folderId || ''),
      clientId: (clientId && String(clientId).trim()) ? String(clientId).trim() : active.googleDrive.clientId,
      clientSecret: (clientSecret && !String(clientSecret).includes('••••')) ? String(clientSecret).trim() : active.googleDrive.clientSecret,
      refreshToken: (refreshToken && !String(refreshToken).includes('••••')) ? String(refreshToken).trim() : active.googleDrive.refreshToken,
      accessToken: (accessToken && !String(accessToken).includes('••••')) ? String(accessToken).trim() : active.googleDrive.accessToken,
    };

    if (accessToken && !String(accessToken).includes('••••')) {
      let settings = await Settings.findOne() || await Settings.create({});
      settings.googleDriveAccessToken = String(accessToken).trim();
      settings.googleDriveEnabled = true;
      if (folderId) settings.googleDriveFolderId = String(folderId).trim();
      await settings.save();
      invalidateConfigCache();
    }

    const result = await testDriveConnection({
      folderId: customConfig.folderId,
      accessToken: customConfig.accessToken,
      customConfig,
    });

    res.json({
      success: true,
      message: `Google Drive connected successfully! Test file uploaded (${result.fileName}).`,
      ...result,
    });
  } catch (err) {
    res.status(400).json({ error: 'Google Drive test failed: ' + err.message });
  }
}

/**
 * Backup entire database snapshot to Google Drive
 * POST /api/settings/backup-to-drive (Admin only)
 */
async function backupDatabaseToDriveAction(req, res) {
  try {
    const { folderId, accessToken } = req.body || {};
    const active = await getActiveConfig();

    const customConfig = {
      enabled: true,
      folderId: (folderId && String(folderId).trim()) ? String(folderId).trim() : active.googleDrive.folderId,
      clientId: active.googleDrive.clientId,
      clientSecret: active.googleDrive.clientSecret,
      refreshToken: active.googleDrive.refreshToken,
      accessToken: (accessToken && !String(accessToken).includes('••••')) ? String(accessToken).trim() : active.googleDrive.accessToken,
    };

    const result = await backupDatabaseToDrive({
      user: req.user,
      folderId: customConfig.folderId,
      accessToken: customConfig.accessToken,
      customConfig,
    });

    createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'export',
      target: 'Database Backup: Google Drive',
      details: `Full database snapshot uploaded to Google Drive folder (${result.filename}, ${result.backupStats?.prenatalPatients} prenatal, ${result.backupStats?.children} children)`,
    }).catch(() => {});

    res.json({
      success: true,
      message: `Database successfully backed up to Google Drive (${result.filename})!`,
      ...result,
    });
  } catch (err) {
    res.status(400).json({ error: 'Google Drive database backup failed: ' + err.message });
  }
}

/**
 * Save Google Drive OAuth Token directly
 * POST /api/settings/save-google-drive-token (Admin only)
 */
async function saveGoogleDriveToken(req, res) {
  try {
    const { accessToken, refreshToken, folderId } = req.body || {};
    if (!accessToken && !refreshToken) {
      return res.status(400).json({ error: 'Access token or refresh token is required.' });
    }

    let settings = await Settings.findOne() || await Settings.create({});
    if (accessToken) settings.googleDriveAccessToken = String(accessToken).trim();
    if (refreshToken) settings.googleDriveRefreshToken = String(refreshToken).trim();
    if (folderId !== undefined) settings.googleDriveFolderId = String(folderId).trim();
    settings.googleDriveEnabled = true;
    await settings.save();
    invalidateConfigCache();

    createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: 'Google Drive Integration',
      details: 'Updated Google Drive OAuth tokens and enabled cloud archiving',
    }).catch(() => {});

    res.json({
      success: true,
      message: 'Google Drive authorization token saved successfully.',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/**
 * Assign and distribute patient addresses realistically to Barangay Kibalabag Puroks & Sitios
 * POST /api/settings/assign-kibalabag-addresses (Admin/Midwife)
 */
async function assignKibalabagAddresses(req, res) {
  try {
    const KIBALABAG_PUROKS = [
      { purok: 'Purok 1', address: 'Purok 1, Barangay Kibalabag, Malaybalay City, Bukidnon', lat: 8.2440, lng: 125.1090 },
      { purok: 'Purok 2', address: 'Purok 2, Barangay Kibalabag, Malaybalay City, Bukidnon', lat: 8.2485, lng: 125.1130 },
      { purok: 'Purok 3', address: 'Purok 3, Barangay Kibalabag, Malaybalay City, Bukidnon', lat: 8.2390, lng: 125.1040 },
      { purok: 'Purok 4', address: 'Purok 4, Barangay Kibalabag, Malaybalay City, Bukidnon', lat: 8.2520, lng: 125.1010 },
      { purok: 'Purok 5', address: 'Purok 5, Barangay Kibalabag, Malaybalay City, Bukidnon', lat: 8.2350, lng: 125.1180 },
      { purok: 'Purok 6', address: 'Purok 6, Barangay Kibalabag, Malaybalay City, Bukidnon', lat: 8.2580, lng: 125.1150 },
      { purok: 'Sitio Ki-ulana', address: 'Sitio Ki-ulana, Barangay Kibalabag, Malaybalay City, Bukidnon', lat: 8.2320, lng: 125.1230 },
      { purok: 'Sitio Mahayag', address: 'Sitio Mahayag, Barangay Kibalabag, Malaybalay City, Bukidnon', lat: 8.2630, lng: 125.0950 },
    ];

    const [prenatals, children] = await Promise.all([
      Prenatal.find({}),
      Child.find({}),
    ]);

    let pIndex = 0;
    for (const p of prenatals) {
      const targetPurok = KIBALABAG_PUROKS[pIndex % KIBALABAG_PUROKS.length];
      p.purok = targetPurok.purok;
      p.address = targetPurok.address;
      p.barangay = 'Kibalabag';
      p.municipality = 'Malaybalay City';
      p.province = 'Bukidnon';
      // Set initial house GPS coordinate near purok village cluster if unassigned
      if (p.latitude == null || p.longitude == null) {
        const offsetLat = ((pIndex * 0.00043) % 0.0016) - 0.0008;
        const offsetLng = (((pIndex * 0.00057) + 0.0002) % 0.0016) - 0.0008;
        p.latitude = parseFloat((targetPurok.lat + offsetLat).toFixed(6));
        p.longitude = parseFloat((targetPurok.lng + offsetLng).toFixed(6));
      }
      // Tag selected patients with realistic risk and checkup appointments
      if (pIndex % 3 === 0) {
        p.highRisk = true;
        if (!p.highRiskReason) p.highRiskReason = 'Adolescent pregnancy / Gestational hypertension monitoring';
      }
      await p.save();
      pIndex++;
    }

    let cIndex = 0;
    for (const c of children) {
      const targetPurok = KIBALABAG_PUROKS[cIndex % KIBALABAG_PUROKS.length];
      c.purok = targetPurok.purok;
      c.address = targetPurok.address;
      c.barangay = 'Kibalabag';
      c.municipality = 'Malaybalay City';
      c.province = 'Bukidnon';
      // Set initial house GPS coordinate near purok village cluster if unassigned
      if (c.latitude == null || c.longitude == null) {
        const offsetLat = (((cIndex + 3) * 0.00038) % 0.0016) - 0.0008;
        const offsetLng = ((((cIndex + 3) * 0.00049) + 0.0003) % 0.0016) - 0.0008;
        c.latitude = parseFloat((targetPurok.lat + offsetLat).toFixed(6));
        c.longitude = parseFloat((targetPurok.lng + offsetLng).toFixed(6));
      }
      await c.save();
      cIndex++;
    }

    createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: 'Geographic Migration: Barangay Kibalabag',
      details: `Assigned official Barangay Kibalabag Purok addresses and GPS coordinates to ${prenatals.length} mothers and ${children.length} children`,
    }).catch(() => {});

    res.json({
      success: true,
      message: `Successfully mapped ${prenatals.length} maternal patients and ${children.length} children to Barangay Kibalabag Puroks!`,
      prenatalsCount: prenatals.length,
      childrenCount: children.length,
    });
  } catch (err) {
    res.status(500).json({ error: 'Address assignment failed: ' + err.message });
  }
}

async function cleanupGoogleTests(req, res) {
  try {
    const { accessToken } = req.body || {};
    const [calRes, driveRes] = await Promise.all([
      cleanupTestCalendarAndTasks(accessToken || null),
      cleanupTestDriveFiles(accessToken || null),
    ]);
    res.json({
      success: true,
      ...calRes,
      ...driveRes,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = {
  getSettings,
  verifyApiPin,
  updateSettings,
  testEmailConfig,
  testSmsConfig,
  testGoogleCalendarConfig,
  saveGoogleCalendarToken,
  syncGoogleCalendarEvent,
  testGoogleDriveConfig,
  backupDatabaseToDriveAction,
  saveGoogleDriveToken,
  cleanupGoogleTests,
  assignKibalabagAddresses,
  restoreDefaultEnv,
  requestEnvOtp,
  confirmEnvRequest,
  checkPendingEnvRequest,
  directApproveEnvLink,
};
