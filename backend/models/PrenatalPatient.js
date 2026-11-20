'use strict';
const mongoose = require('mongoose');

// ── 3NF Prenatal Patient Schema (patient-level attributes only) ──

const prenatalSchema = new mongoose.Schema({
  familySerialNo:           { type: String, default: '', trim: true, maxlength: 30 },
  dateOfRegistration:       { type: String, default: '' },
  firstName:                { type: String, required: true, trim: true, maxlength: 50 },
  middleInitial:            { type: String, default: 'N/A', trim: true, maxlength: 50 },  // "N/A" if none
  lastName:                 { type: String, required: true, trim: true, maxlength: 50 },
  contact:                  { type: String, default: '' },
  purokId:                  { type: mongoose.Schema.Types.ObjectId, ref: 'Purok', default: null },
  socioEconomicStatus:      { type: String, enum: ['NHTS', 'Non-NHTS', ''], default: '' },
  ageCategory:              { type: String, enum: ['10-14 y/o', '15-19 y/o', '20-49 y/o', '50+ y/o', ''], default: '' },
  lmp:                      { type: String, default: '' },
  edc:                      { type: String, default: '' },
  gravida:                  { type: Number, default: 0 },
  para:                     { type: Number, default: 0 },
  nutritionalAssessmentBMI: { type: String, enum: ['Low <18.5', 'Normal 18.5-22.9', 'High ≥23.0', ''], default: '' },
  fimStatus:                { type: String, enum: ['Check', 'Cross', ''], default: '' },
  highRisk:                 { type: Boolean, default: false },
  highRiskNote:             { type: String, default: '' },
  status:                   { type: String, default: 'Active', enum: ['Active', 'Delivered', 'High-Risk', 'Archived'] },
  archived:                 { type: Boolean, default: false },
  createdById:              { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  remarks:                  { type: String, default: '' },
}, { timestamps: true });

function computePrenatalFullName(doc) {
  const rawMi = (doc.middleInitial || '').trim();
  const mi = rawMi && rawMi !== 'N/A'
    ? (rawMi.length === 1 ? ` ${rawMi}.` : ` ${rawMi}`)
    : '';
  return `${doc.firstName || ''}${mi} ${doc.lastName || ''}`.trim();
}

// Pre-validate hook for patient field validation and explicit defaults
prenatalSchema.pre('validate', function(next) {
  const rawMi = (this.middleInitial || '').trim();
  if (/[0-9]/.test(this.firstName || '') || (rawMi !== 'N/A' && /[0-9]/.test(rawMi)) || /[0-9]/.test(this.lastName || '')) {
    return next(new Error('First Name, Middle Name, and Last Name cannot contain numbers.'));
  }
  if (this.status === undefined || this.status === null || this.status === '') this.status = 'Active';
  if (this.highRisk === undefined || this.highRisk === null) this.highRisk = false;
  if (this.archived === undefined || this.archived === null) this.archived = false;
  if (this.gravida === undefined || this.gravida === null) this.gravida = 0;
  if (this.para === undefined || this.para === null) this.para = 0;

  if (['10-14 y/o', '15-19 y/o', '50+ y/o'].includes(this.ageCategory)) {
    this.highRisk = true;
    const ageNote = `High-risk maternal age category (${this.ageCategory})`;
    if (!this.highRiskNote) {
      this.highRiskNote = ageNote;
    } else if (!this.highRiskNote.toLowerCase().includes('age category')) {
      this.highRiskNote = `${this.highRiskNote}; ${ageNote}`;
    }
  }

  if (this.age != null && this.age !== '' && (Number(this.age) < 10 || Number(this.age) > 60)) {
    return next(new Error('Maternal age must be between 10 and 60 years.'));
  }
  if (this.para != null && this.gravida != null && Number(this.para) > Number(this.gravida)) {
    return next(new Error('Para (viable births) cannot exceed Gravida (total pregnancies).'));
  }
  next();
});

// Derived virtuals for name and fullName (3NF: not duplicated in storage)
prenatalSchema.virtual('name').get(function() {
  return computePrenatalFullName(this);
});

prenatalSchema.virtual('fullName').get(function() {
  return computePrenatalFullName(this);
});

// Include virtuals in JSON and Object output
prenatalSchema.set('toJSON', { virtuals: true });
prenatalSchema.set('toObject', { virtuals: true });

prenatalSchema.index({ archived: 1, createdAt: -1 });
prenatalSchema.index({ status: 1 });
prenatalSchema.index({ lastName: 1, firstName: 1 });
prenatalSchema.index({ purokId: 1 });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
prenatalSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('PrenatalPatient', prenatalSchema);
