'use strict';
const mongoose = require('mongoose');

const otpTokenSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
  },
  otpHash: {
    type: String,
    required: true,
  },
  purpose: {
    type: String,
    enum: ['FIRST_LOGIN', 'FORGOT_PASSWORD'],
    required: true,
  },
  attempts: {
    type: Number,
    default: 0,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
  used: {
    type: Boolean,
    default: false,
  },
}, { timestamps: true });

// TTL index to automatically purge expired OTP documents after 1 hour
otpTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });
otpTokenSchema.index({ userId: 1, purpose: 1 });

module.exports = mongoose.model('OtpToken', otpTokenSchema);
