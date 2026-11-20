'use strict';
const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name:               { type: String, required: true, trim: true },
  username:           { type: String, required: true, unique: true, trim: true, lowercase: true },
  email:              { type: String, default: '', trim: true, lowercase: true },
  passwordHash:       { type: String, required: true },
  role:               { type: String, required: true, enum: ['Admin', 'Midwife', 'BHW'] },
  profession:         { type: String, enum: ['IT Specialist', 'Midwife', 'BHW', ''], default: '' },
  pendingProfession: {
    profession:  { type: String, enum: ['IT Specialist', 'Midwife', 'BHW', ''], default: '' },
    codeHash:    { type: String, default: '' },
    requestedBy: { type: String, default: '' },
    requestedAt: { type: Date, default: null },
    expiresAt:   { type: Date, default: null },
  },
  contact:            { type: String, default: '' },
  status:             { type: String, default: 'Active', enum: ['Active', 'Archived'] },
  lastLogin:          { type: Date, default: null },
  lastActive:         { type: Date, default: null },
  isOnline:           { type: Boolean, default: false },
  profilePhotoUrl:    { type: String, default: null },  // file path/URL or null
  mustChangePassword: { type: Boolean, default: false }, // force change on next login
  isFirstLogin:       { type: Boolean, default: false },
  isOtpVerified:      { type: Boolean, default: false },
  isGoogleVerified:   { type: Boolean, default: false },
  googleId:           { type: String, default: null },
  googleEmail:        { type: String, default: null, trim: true, lowercase: true },
}, { timestamps: true });

// Backward-compatible virtual alias for profilePhoto -> profilePhotoUrl
userSchema.virtual('profilePhoto')
  .get(function () {
    return this.profilePhotoUrl || null;
  })
  .set(function (val) {
    this.profilePhotoUrl = val || null;
  });

// Ensure pendingProfession always has the full 5-field structure
userSchema.pre('validate', function (next) {
  const pp = this.pendingProfession || {};
  this.pendingProfession = {
    profession:  pp.profession || '',
    codeHash:    pp.codeHash || '',
    requestedBy: pp.requestedBy || '',
    requestedAt: pp.requestedAt || null,
    expiresAt:   pp.expiresAt || null,
  };
  next();
});

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('passwordHash')) return next();
  this.passwordHash = await bcrypt.hash(this.passwordHash, 10);
  next();
});

// Compare plain password against stored hash
userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

// Strip passwordHash from JSON responses and keep profilePhoto compatibility
userSchema.methods.toJSON = function () {
  const obj = this.toObject({ virtuals: true });
  delete obj.passwordHash;
  if (obj.profilePhoto === undefined) {
    obj.profilePhoto = obj.profilePhotoUrl || null;
  }
  return obj;
};

userSchema.set('toObject', { virtuals: true });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
userSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('User', userSchema);
