'use strict';
require('dotenv').config();
const Settings = require('../models/Settings');

let cachedSettings = null;
let lastFetchTime = 0;
let fetchSettingsPromise = null;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5-minute in-memory cache (instantly cleared when admin saves settings)

function invalidateConfigCache() {
  cachedSettings = null;
  lastFetchTime = 0;
  fetchSettingsPromise = null;
}

async function getRawSettings() {
  const now = Date.now();
  if (cachedSettings && (now - lastFetchTime < CACHE_TTL_MS)) {
    return cachedSettings;
  }
  if (fetchSettingsPromise) {
    return fetchSettingsPromise;
  }

  fetchSettingsPromise = (async () => {
    try {
      let settings = await Settings.findOne().lean();
      if (!settings) {
        settings = await Settings.create({});
        settings = settings.toObject ? settings.toObject() : settings;
      }
      cachedSettings = settings;
      lastFetchTime = Date.now();
      return settings;
    } catch (err) {
      console.warn('configHelper: failed to read DB settings, using env fallback:', err.message);
      return null;
    } finally {
      fetchSettingsPromise = null;
    }
  })();

  return fetchSettingsPromise;
}

/**
 * Returns merged active configuration.
 * Client/Admin credentials in DB override/replace the .env credentials.
 * If DB credentials are empty, falls back to .env values.
 */
async function getActiveConfig() {
  const s = await getRawSettings() || {};

  // --- Google OAuth Config ---
  // If explicitly disabled in DB, enabled = false. Default is true if undefined.
  const googleEnabled = s.googleAuthEnabled !== undefined ? Boolean(s.googleAuthEnabled) : true;
  const dbGoogleClientId = (s.googleClientId || '').trim();
  const rawDbGoogleSecret = (s.googleClientSecret || '').trim();
  const dbGoogleClientSecret = rawDbGoogleSecret.length >= 16 ? rawDbGoogleSecret : '';
  const envGoogleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const envGoogleClientSecret = (process.env.GOOGLE_CLIENT_SECRET || process.env.GOOGLE_CALENDAR_CLIENT_SECRET || '').trim();

  const googleClientId = dbGoogleClientId || envGoogleClientId;
  const googleClientSecret = dbGoogleClientSecret || envGoogleClientSecret || (s.googleCalendarClientSecret || '').trim();
  const isGoogleOverridden = !!dbGoogleClientId;

  // --- Email / SMTP Config ---
  const emailEnabled = process.env.EMAIL_ENABLED !== undefined
    ? (process.env.EMAIL_ENABLED === 'true')
    : (s.emailEnabled !== undefined ? Boolean(s.emailEnabled) : true);
  const dbEmailHost = (s.emailHost || '').trim();
  const dbEmailPort = s.emailPort ? Number(s.emailPort) : null;
  const dbEmailUser = (s.emailUser || '').trim();
  const dbEmailPass = (s.emailPass || '').trim();
  const dbEmailFrom = (s.emailFrom || '').trim();
  const dbAppUrl = (s.appUrl || '').trim();

  const envEmailHost = (process.env.EMAIL_HOST || 'smtp.gmail.com').trim();
  const envEmailPort = Number(process.env.EMAIL_PORT || 587);
  const envEmailSecure = process.env.EMAIL_SECURE === 'true';
  const envEmailUser = (process.env.EMAIL_USER || '').trim();
  const envEmailPass = (process.env.EMAIL_PASS || '').trim();
  const envEmailFrom = (process.env.EMAIL_FROM || '').trim();
  const envAppUrl = (process.env.APP_URL || 'http://localhost:3000').trim();

  // Only use DB email credentials if BOTH user AND pass are present in DB.
  // This prevents a partial DB save (e.g. user filled email but left password blank)
  // from breaking email by mixing DB user with .env pass or vice versa.
  const dbEmailFullyConfigured = !!(dbEmailUser && dbEmailPass);
  const emailHost = dbEmailFullyConfigured ? (dbEmailHost || envEmailHost) : envEmailHost;
  const emailPort = dbEmailFullyConfigured ? (dbEmailPort || envEmailPort) : envEmailPort;
  const emailSecure = typeof s.emailSecure === 'boolean' ? s.emailSecure : envEmailSecure;
  const emailUser = dbEmailFullyConfigured ? dbEmailUser : envEmailUser;
  const emailPass = dbEmailFullyConfigured ? dbEmailPass : envEmailPass;
  const emailFrom = dbEmailFrom || envEmailFrom || (emailUser ? `"Kibalabag Health Center" <${emailUser}>` : '');
  const appUrl = dbAppUrl || envAppUrl;
  const isEmailOverridden = dbEmailFullyConfigured;

  // --- SMS Config ---
  const smsEnabled = process.env.SMS_ENABLED !== undefined
    ? (process.env.SMS_ENABLED === 'true')
    : Boolean(s.smsEnabled);
  const envSmsApiKey = (process.env.TEXTBEE_API_KEY || process.env.SEMAPHORE_API_KEY || '').trim();
  const envSmsSenderName = (process.env.TEXTBEE_DEVICE_ID || process.env.SEMAPHORE_SENDER_NAME || 'BHIS').trim();
  const envSimSubscriptionId = Number(process.env.TEXTBEE_SIM_SUBSCRIPTION_ID || 2);
  const smsApiKey = (s.smsApiKey || '').trim() || envSmsApiKey;
  const smsSenderName = (s.smsSenderName || '').trim() || envSmsSenderName;
  const smsSimSubscriptionId = (s.smsSimSubscriptionId !== undefined && s.smsSimSubscriptionId !== null && s.smsSimSubscriptionId !== '')
    ? Number(s.smsSimSubscriptionId)
    : envSimSubscriptionId;
  const isSmsOverridden = !!(s.smsApiKey || '').trim();

  // --- reCAPTCHA Config ---
  const reCaptchaEnabled = process.env.RECAPTCHA_ENABLED !== undefined
    ? (process.env.RECAPTCHA_ENABLED === 'true')
    : (s.reCaptchaEnabled !== undefined ? Boolean(s.reCaptchaEnabled) : false);
  const dbReCaptchaSiteKey = (s.reCaptchaSiteKey || '').trim();
  const dbReCaptchaSecretKey = (s.reCaptchaSecretKey || '').trim();
  const envReCaptchaSiteKey = (process.env.RECAPTCHA_SITE_KEY || '').trim();
  const envReCaptchaSecretKey = (process.env.RECAPTCHA_SECRET_KEY || '').trim();

  const reCaptchaSiteKey = envReCaptchaSiteKey || dbReCaptchaSiteKey;
  const reCaptchaSecretKey = envReCaptchaSecretKey || dbReCaptchaSecretKey;
  const isReCaptchaOverridden = !!(dbReCaptchaSiteKey || dbReCaptchaSecretKey);

  // --- Google Calendar & Tasks Config ---
  const googleCalendarEnabled = process.env.GOOGLE_CALENDAR_ENABLED !== undefined
    ? (process.env.GOOGLE_CALENDAR_ENABLED === 'true')
    : (s.googleCalendarEnabled !== undefined ? Boolean(s.googleCalendarEnabled) : true);
  const dbGcalId = (s.googleCalendarId || '').trim();
  const dbGcalClientId = (s.googleCalendarClientId || '').trim();
  const dbGcalClientSecret = (s.googleCalendarClientSecret || '').trim();
  const dbGcalRefreshToken = (s.googleCalendarRefreshToken || '').trim();
  const dbGcalAccessToken = (s.googleCalendarAccessToken || '').trim();

  const envGcalId = (process.env.GOOGLE_CALENDAR_ID || 'primary').trim();
  const envGcalClientId = (process.env.GOOGLE_CALENDAR_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || '').trim();
  const envGcalClientSecret = (process.env.GOOGLE_CALENDAR_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const envGcalRefreshToken = (process.env.GOOGLE_CALENDAR_REFRESH_TOKEN || '').trim();
  const envGcalAccessToken = (process.env.GOOGLE_CALENDAR_ACCESS_TOKEN || '').trim();

  const googleCalendarId = dbGcalId || envGcalId || 'primary';
  const googleCalendarClientId = dbGcalClientId || envGcalClientId || googleClientId;
  const googleCalendarClientSecret = dbGcalClientSecret || envGcalClientSecret;
  const googleCalendarRefreshToken = dbGcalRefreshToken || envGcalRefreshToken;
  const googleCalendarAccessToken = dbGcalAccessToken || envGcalAccessToken;
  const isGoogleCalendarOverridden = !!(dbGcalClientId || dbGcalRefreshToken || dbGcalAccessToken);

  // --- Google Drive Config ---
  const googleDriveEnabled = process.env.GOOGLE_DRIVE_ENABLED !== undefined
    ? (process.env.GOOGLE_DRIVE_ENABLED === 'true')
    : (s.googleDriveEnabled !== undefined ? Boolean(s.googleDriveEnabled) : false);
  const dbDriveFolderId = (s.googleDriveFolderId || '').trim();
  const dbDriveClientId = (s.googleDriveClientId || '').trim();
  const dbDriveClientSecret = (s.googleDriveClientSecret || '').trim();
  const dbDriveRefreshToken = (s.googleDriveRefreshToken || '').trim();
  const dbDriveAccessToken = (s.googleDriveAccessToken || '').trim();

  const envDriveFolderId = (process.env.GOOGLE_DRIVE_FOLDER_ID || '').trim();
  const envDriveClientId = (process.env.GOOGLE_DRIVE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || '').trim();
  const envDriveClientSecret = (process.env.GOOGLE_DRIVE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const envDriveRefreshToken = (process.env.GOOGLE_DRIVE_REFRESH_TOKEN || '').trim();
  const envDriveAccessToken = (process.env.GOOGLE_DRIVE_ACCESS_TOKEN || '').trim();

  const googleDriveFolderId = dbDriveFolderId || envDriveFolderId;
  const googleDriveClientId = dbDriveClientId || envDriveClientId || googleCalendarClientId;
  const googleDriveClientSecret = dbDriveClientSecret || envDriveClientSecret || googleCalendarClientSecret;
  const googleDriveRefreshToken = dbDriveRefreshToken || envDriveRefreshToken || googleCalendarRefreshToken;
  const googleDriveAccessToken = dbDriveAccessToken || envDriveAccessToken || googleCalendarAccessToken;
  const isGoogleDriveOverridden = !!(dbDriveFolderId || dbDriveClientId || dbDriveRefreshToken || dbDriveAccessToken);

  // --- Google Maps & Public Facility Location Config ---
  const facilityMapEnabled = s.facilityMapEnabled !== undefined ? Boolean(s.facilityMapEnabled) : true;
  const facilityMapEmbedUrl = (s.facilityMapEmbedUrl || '').trim() || 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d15814.770284483863!2d125.1011833!3d8.1578496!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x32ff19f7b1154c59%3A0x6b63c9b8abcefa6e!2sKibalabag%2C%20Malaybalay%20City%2C%20Bukidnon!5e0!3m2!1sen!2sph!4v1700000000000!5m2!1sen!2sph';
  const facilityMapTitle = (s.facilityMapTitle || '').trim() || 'Kibalabag Barangay Health Station';
  const facilityMapDirections = (s.facilityMapDirections || '').trim() || 'Located adjacent to the Barangay Hall Complex, Barangay Kibalabag, Malaybalay City, Bukidnon.';

  // Return cached/merged configuration

  return {
    rawSettings: s,
    facilityMap: {
      enabled: facilityMapEnabled,
      embedUrl: facilityMapEmbedUrl,
      title: facilityMapTitle,
      directions: facilityMapDirections,
    },
    google: {
      enabled: googleEnabled,
      clientId: googleClientId,
      clientSecret: googleClientSecret,
      isOverridden: isGoogleOverridden,
      hasEnvFallback: !!envGoogleClientId,
    },
    email: {
      enabled: emailEnabled,
      host: emailHost,
      port: emailPort,
      secure: emailSecure,
      user: emailUser,
      pass: emailPass,
      from: emailFrom,
      appUrl: appUrl,
      isOverridden: isEmailOverridden,
      hasEnvFallback: !!envEmailUser,
    },
    sms: {
      enabled: smsEnabled,
      apiKey: smsApiKey,
      senderName: smsSenderName,
      simSubscriptionId: smsSimSubscriptionId,
      isOverridden: isSmsOverridden,
      hasEnvFallback: !!envSmsApiKey,
    },
    reCaptcha: {
      enabled: reCaptchaEnabled && !!reCaptchaSiteKey && !!reCaptchaSecretKey,
      rawEnabled: reCaptchaEnabled,
      siteKey: reCaptchaSiteKey,
      secretKey: reCaptchaSecretKey,
      isOverridden: isReCaptchaOverridden,
      hasEnvFallback: !!envReCaptchaSiteKey,
    },
    googleCalendar: {
      enabled: googleCalendarEnabled,
      calendarId: googleCalendarId,
      clientId: googleCalendarClientId,
      clientSecret: googleCalendarClientSecret,
      refreshToken: googleCalendarRefreshToken,
      accessToken: googleCalendarAccessToken,
      isOverridden: isGoogleCalendarOverridden,
      hasEnvFallback: !!envGcalClientId,
      hasToken: !!(googleCalendarAccessToken || googleCalendarRefreshToken),
    },
    googleDrive: {
      enabled: googleDriveEnabled,
      folderId: googleDriveFolderId,
      clientId: googleDriveClientId,
      clientSecret: googleDriveClientSecret,
      refreshToken: googleDriveRefreshToken,
      accessToken: googleDriveAccessToken,
      isOverridden: isGoogleDriveOverridden,
      hasEnvFallback: !!envDriveClientId,
      hasToken: !!(googleDriveAccessToken || googleDriveRefreshToken),
    }
  };
}

module.exports = {
  getActiveConfig,
  invalidateConfigCache,
  getRawSettings,
};
