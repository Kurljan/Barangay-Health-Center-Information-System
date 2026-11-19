'use strict';
const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema({
  // Health Center & Barangay Identity
  barangayName:      { type: String, default: 'Barangay San Jose' },
  municipality:      { type: String, default: 'Municipality of San Pedro, Laguna' },
  healthCenterName:  { type: String, default: 'San Jose Barangay Health Center' },
  address:           { type: String, default: 'Brgy. San Jose, San Pedro, Laguna 4023' },
  contact:           { type: String, default: '(049) 561-2345' },
  facilityLogo:      { type: String, default: '' },

  // --- API & INTEGRATION CONFIGURATIONS ---
  // Google OAuth / GIS Integration
  googleAuthEnabled: { type: Boolean, default: true },
  googleClientId:     { type: String, default: '' },
  googleClientSecret: { type: String, default: '' },

  // Email / SMTP Service Integration
  emailEnabled:       { type: Boolean, default: true },
  emailHost:          { type: String, default: '' },
  emailPort:          { type: Number, default: 587 },
  emailSecure:        { type: Boolean, default: false },
  emailUser:          { type: String, default: '' },
  emailPass:          { type: String, default: '' },
  emailFrom:          { type: String, default: '' },
  appUrl:             { type: String, default: '' },

  // SMS Notification API Integration
  smsEnabled:           { type: Boolean, default: false },
  smsApiKey:            { type: String, default: '' },
  smsSenderName:        { type: String, default: '' },
  smsSimSubscriptionId: { type: Number, default: 2 },

  // Google reCAPTCHA v2 Security Integration
  reCaptchaEnabled:   { type: Boolean, default: false },
  reCaptchaSiteKey:   { type: String, default: '' },
  reCaptchaSecretKey: { type: String, default: '' },

  // Google Calendar & Tasks Automated Sync Integration
  googleCalendarEnabled:      { type: Boolean, default: true },
  googleCalendarId:           { type: String, default: 'primary' },
  googleCalendarClientId:     { type: String, default: '' },
  googleCalendarClientSecret: { type: String, default: '' },
  googleCalendarRefreshToken: { type: String, default: '' },
  googleCalendarAccessToken:  { type: String, default: '' },

  // Google Drive Cloud Backup & Archiving Integration
  googleDriveEnabled:      { type: Boolean, default: false },
  googleDriveFolderId:     { type: String, default: '' },
  googleDriveClientId:     { type: String, default: '' },
  googleDriveClientSecret: { type: String, default: '' },
  googleDriveRefreshToken: { type: String, default: '' },
  googleDriveAccessToken:  { type: String, default: '' },

  // Google Maps & Public Facility Location Embed API
  facilityMapEnabled:      { type: Boolean, default: true },
  facilityMapEmbedUrl:     { type: String, default: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d15814.770284483863!2d125.1011833!3d8.1578496!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x32ff19f7b1154c59%3A0x6b63c9b8abcefa6e!2sKibalabag%2C%20Malaybalay%20City%2C%20Bukidnon!5e0!3m2!1sen!2sph!4v1700000000000!5m2!1sen!2sph' },
  facilityMapTitle:        { type: String, default: 'Kibalabag Barangay Health Station' },
  facilityMapDirections:   { type: String, default: 'Located adjacent to the Barangay Hall Complex, Barangay Kibalabag, Malaybalay City, Bukidnon.' },
}, { timestamps: true });

// Only ever one settings document in the collection (singleton pattern)
const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
settingsSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('Settings', settingsSchema);
