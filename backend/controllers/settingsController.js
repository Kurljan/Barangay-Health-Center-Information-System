'use strict';
const Settings = require('../models/Settings');
const { createAuditLog } = require('../middleware/audit');
const { getActiveConfig, invalidateConfigCache, getRawSettings } = require('../utils/configHelper');
const { testSmtpConnection } = require('../utils/mailer');

/**
 * Strips/masks raw secret credentials before sending settings to client
 */
function sanitizeSettingsForAdmin(settingsDoc) {
  const s = typeof settingsDoc.toObject === 'function' ? settingsDoc.toObject() : { ...settingsDoc };
  if (s.emailPass) s.emailPass = '••••••••';
  if (s.smsApiKey) s.smsApiKey = '••••••••';
  if (s.googleClientSecret) s.googleClientSecret = '••••••••';
  if (s.reCaptchaSecretKey) s.reCaptchaSecretKey = '••••••••';
  return s;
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
      // Return sanitized configuration for Admin UI (secrets masked)
      res.json({
        settings: sanitizeSettingsForAdmin(settings),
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
            enabled: settings.emailEnabled !== false,
            host: settings.emailHost || '',
            port: settings.emailPort || 587,
            secure: !!settings.emailSecure,
            user: settings.emailUser || '',
            hasPassword: !!settings.emailPass,
            hasEnvFallback: !!process.env.EMAIL_USER,
            envUser: process.env.EMAIL_USER || '',
            from: settings.emailFrom || '',
            appUrl: settings.appUrl || '',
            isOverridden: !!(settings.emailUser && settings.emailUser.trim()),
          },
          sms: {
            enabled: !!settings.smsEnabled,
            apiKey: settings.smsApiKey || '',
            senderName: settings.smsSenderName || '',
            hasEnvFallback: !!process.env.SEMAPHORE_API_KEY,
            isOverridden: !!(settings.smsApiKey && settings.smsApiKey.trim()),
          },
          reCaptcha: {
            enabled: settings.reCaptchaEnabled !== undefined ? Boolean(settings.reCaptchaEnabled) : (process.env.RECAPTCHA_ENABLED === 'true'),
            siteKey: settings.reCaptchaSiteKey || process.env.RECAPTCHA_SITE_KEY || '',
            hasSecretKey: !!(settings.reCaptchaSecretKey || process.env.RECAPTCHA_SECRET_KEY),
            hasEnvFallback: !!process.env.RECAPTCHA_SITE_KEY,
            envSiteKey: process.env.RECAPTCHA_SITE_KEY || '',
            isOverridden: !!(settings.reCaptchaSiteKey && settings.reCaptchaSiteKey.trim()),
          }
        }
      });
    } else {
      // Public / non-admin safe view (no secrets)
      res.json({
        settings: {
          barangayName: settings.barangayName,
          municipality: settings.municipality,
          healthCenterName: settings.healthCenterName,
          address: settings.address,
          contact: settings.contact,
          googleAuthEnabled: settings.googleAuthEnabled !== false,
          emailEnabled: settings.emailEnabled !== false,
          smsEnabled: Boolean(settings.smsEnabled),
          reCaptchaEnabled: Boolean(settings.reCaptchaEnabled && (settings.reCaptchaSiteKey || process.env.RECAPTCHA_SITE_KEY) && (settings.reCaptchaSecretKey || process.env.RECAPTCHA_SECRET_KEY)),
          reCaptchaSiteKey: settings.reCaptchaEnabled ? (settings.reCaptchaSiteKey || process.env.RECAPTCHA_SITE_KEY || '') : '',
        }
      });
    }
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
    // Only update email password if a new value is actually provided (not blank or placeholder)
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

    await settings.save();
    invalidateConfigCache();

    await createAuditLog({
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      action: 'update',
      target: 'System & API Settings',
      details: 'Updated barangay identity and API configuration credentials',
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
        }
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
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
 * Restore system default (.env) credentials for a service or all services
 * POST /api/settings/restore-env (Admin only)
 */
async function restoreDefaultEnv(req, res) {
  try {
    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create({});
    }

    const { service = 'all' } = req.body || {};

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
        }
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = {
  getSettings,
  updateSettings,
  testEmailConfig,
  restoreDefaultEnv,
};
