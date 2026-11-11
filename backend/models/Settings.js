'use strict';
const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema({
  // Health Center & Barangay Identity
  barangayName:      { type: String, default: 'Barangay San Jose' },
  municipality:      { type: String, default: 'Municipality of San Pedro, Laguna' },
  healthCenterName:  { type: String, default: 'San Jose Barangay Health Center' },
  address:           { type: String, default: 'Brgy. San Jose, San Pedro, Laguna 4023' },
  contact:           { type: String, default: '(049) 561-2345' },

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
  smsEnabled:         { type: Boolean, default: false },
  smsApiKey:          { type: String, default: '' },
  smsSenderName:      { type: String, default: '' },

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
}, { timestamps: true });

// Only ever one settings document in the collection (singleton pattern)
module.exports = mongoose.model('Settings', settingsSchema);
