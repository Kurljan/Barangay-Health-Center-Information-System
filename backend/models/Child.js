'use strict';
const mongoose = require('mongoose');

const vaccineGivenSchema = new mongoose.Schema({
  vaccineId:      { type: String, required: true },  // e.g. 'bcg', 'hepb', 'pentavalent', or ObjectId
  vaccineRef:     { type: mongoose.Schema.Types.ObjectId, ref: 'Vaccine', default: null },
  dose:           { type: Number, required: true },   // 1, 2, 3...
  date:           { type: String, default: '' },   // ISO date given or scheduled
  status:         { type: String, enum: ['Scheduled', 'Given'], default: 'Given' },
  givenBy:        { type: String, default: '' },      // Vaccinator name / role
  administeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  lotNumber: { type: String, default: '' },      // Vaccine vial lot/batch number
  site:          { type: String, default: '' },      // Injection or administration site
  remarks:       { type: String, default: '' },      // Clinical notes / AEFI observations
  scheduledTime: { type: String, default: '' },      // Time or session (e.g., Morning 8:00 AM - 11:30 AM)
  venue:         { type: String, default: '' },      // Vaccination clinic / site (e.g., Barangay Health Center)
}, { _id: true });

const childSchema = new mongoose.Schema({
  name:        { type: String, default: '', trim: true },
  firstName:   { type: String, trim: true, default: '' },
  middleName:  { type: String, trim: true, default: '' },
  lastName:    { type: String, trim: true, default: '' },
  suffix:      { type: String, trim: true, default: '' },
  dob:         { type: String, required: true },    // Date of birth (ISO date string)
  sex:         { type: String, required: true, enum: ['Male', 'Female'] },
  motherName:  { type: String, required: true, trim: true },
  motherId:    { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalPatient', default: null },
  address:     { type: String, default: '' },
  purok:       { type: String, default: '' },
  purokId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Purok', default: null },
  contact:     { type: String, default: '' },
  vaccines:    [vaccineGivenSchema],               // Array of doses actually given
  createdBy:   { type: String, default: '' },
  createdById: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  archived:    { type: Boolean, default: false },
}, { timestamps: true });

// Pre-validate hook to ensure name field is always synchronized
childSchema.pre('validate', function(next) {
  if (this.firstName || this.lastName) {
    const parts = [this.firstName, this.middleName, this.lastName, this.suffix].filter(Boolean);
    this.name = parts.join(' ').replace(/\s+/g, ' ').trim();
  }
  next();
});

// Virtual for full name
childSchema.virtual('fullName').get(function() {
  if (this.firstName || this.lastName) {
    const parts = [this.firstName, this.middleName, this.lastName, this.suffix].filter(Boolean);
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }
  return this.name || '';
});

childSchema.set('toJSON', { virtuals: true });
childSchema.set('toObject', { virtuals: true });

childSchema.index({ archived: 1, createdAt: -1 });
childSchema.index({ name: 1 });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
childSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('Child', childSchema);
