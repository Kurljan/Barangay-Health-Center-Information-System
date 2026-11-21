'use strict';
const mongoose = require('mongoose');

const childSchema = new mongoose.Schema({
  firstName:   { type: String, required: true, trim: true, maxlength: 50 },
  middleName:  { type: String, trim: true, default: '', maxlength: 50 },
  lastName:    { type: String, required: true, trim: true, maxlength: 50 },
  suffix:      { type: String, trim: true, default: '', maxlength: 10 },
  dob:         { type: String, required: true },    // Date of birth (ISO date string)
  sex:         { type: String, required: true, enum: ['Male', 'Female'] },
  motherId:    { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalPatient', default: null },
  purokId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Purok', default: null },
  contact:     { type: String, default: '', trim: true, maxlength: 20 },
  archived:    { type: Boolean, default: false },
  createdById: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

function computeChildFullName(doc) {
  if (doc.firstName || doc.lastName) {
    const parts = [doc.firstName, doc.middleName, doc.lastName, doc.suffix].filter(Boolean);
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }
  return doc._legacyName || '';
}

childSchema.pre('validate', function(next) {
  if (!this.firstName && !this.lastName && this._legacyName) {
    const parts = String(this._legacyName).trim().split(/\s+/);
    this.firstName = parts[0] || '';
    this.lastName = parts.length > 1 ? parts.slice(1).join(' ') : parts[0];
  }
  if (this.archived === undefined || this.archived === null) {
    this.archived = false;
  }
  const rawMid = (this.middleName || '').trim();
  const invalidNameRe = /[^A-Za-zÀ-ÿ\s'\-.]/;
  if (invalidNameRe.test(this.firstName || '') || (rawMid && rawMid !== 'N/A' && invalidNameRe.test(rawMid)) || invalidNameRe.test(this.lastName || '')) {
    return next(new Error('Child First Name, Middle Name, and Last Name can only contain letters, spaces, hyphens, apostrophes, and periods.'));
  }
  if (this.dob) {
    const cleanDob = String(this.dob).split('T')[0].trim();
    const year = Number(cleanDob.slice(0, 4));
    const currentYear = new Date().getFullYear();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDob) || isNaN(year) || year < currentYear - 18) {
      return next(new Error(`Unrealistic Date of Birth "${this.dob}". Child DOB must be within the last 18 years.`));
    }
  }
  next();
});

// Derived virtuals for name, fullName, and motherName (3NF: not duplicated in storage)
childSchema.virtual('name')
  .get(function() {
    return computeChildFullName(this);
  })
  .set(function(val) {
    this._legacyName = val;
  });

childSchema.virtual('fullName').get(function() {
  return computeChildFullName(this);
});

childSchema.virtual('motherName')
  .get(function() {
    if (this.motherId && typeof this.motherId === 'object') {
      if (this.motherId.name) return this.motherId.name;
      if (this.motherId.firstName || this.motherId.lastName) {
        const rawMi = (this.motherId.middleInitial || '').trim();
        const mi = rawMi && rawMi !== 'N/A'
          ? (rawMi.length === 1 ? ` ${rawMi}.` : ` ${rawMi}`)
          : '';
        return `${this.motherId.firstName || ''}${mi} ${this.motherId.lastName || ''}`.trim();
      }
    }
    return this._motherName || '';
  })
  .set(function(val) {
    this._motherName = val;
  });

childSchema.set('toJSON', { virtuals: true });
childSchema.set('toObject', { virtuals: true });

childSchema.index({ archived: 1, createdAt: -1 });
childSchema.index({ lastName: 1, firstName: 1 });
childSchema.index({ motherId: 1 });
childSchema.index({ purokId: 1 });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
childSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('Child', childSchema);
