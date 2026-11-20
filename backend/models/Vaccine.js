'use strict';
const mongoose = require('mongoose');

const vaccineSchema = new mongoose.Schema({
  code:                { type: String, required: true, unique: true, trim: true, lowercase: true },
  name:                { type: String, required: true, unique: true, trim: true },
  totalDoses:          { type: Number, default: 1 },
  recommendedAgeWeeks: { type: mongoose.Schema.Types.Mixed, default: 0 },
  allowedSites:        [{ type: String, trim: true }],
  isMaternal:          { type: Boolean, default: false },
  isActive:            { type: Boolean, default: true },
  description:         { type: String, default: '' },
  route:               { type: String, default: '' },   // e.g. 'Intradermal (ID)', 'Intramuscular (IM)', 'Oral (PO)', 'Subcutaneous (SC)'
  site:                { type: String, default: '' },   // e.g. 'Right Deltoid', 'Left Anterolateral Thigh', 'Mouth'
  dosage:              { type: String, default: '' },   // e.g. '0.05 mL', '0.5 mL', '2 drops'
  aliases:             [{ type: String, trim: true }],  // legacy or alternate codes e.g. ['dpt', 'penta']
  doses: [{
    dose:           Number,
    dayOffset:      Number,
    label:          String,
    recommendedAge: String
  }]
}, { timestamps: true });

vaccineSchema.pre('validate', function(next) {
  if (!this.code && this.name) {
    this.code = String(this.name).toLowerCase().replace(/[^a-z0-9]+/g, '');
  }
  if (Array.isArray(this.doses) && this.doses.length > 0) {
    if (!this.totalDoses || this.totalDoses < this.doses.length) {
      this.totalDoses = this.doses.length;
    }
    if (this.recommendedAgeWeeks === undefined || this.recommendedAgeWeeks === null) {
      const weeks = this.doses.map(d => Math.round(Number(d.dayOffset || 0) / 7));
      this.recommendedAgeWeeks = weeks.length === 1 ? weeks[0] : weeks;
    }
  }
  if ((!this.allowedSites || this.allowedSites.length === 0) && this.site) {
    this.allowedSites = [this.site];
  }
  if (!this.site && Array.isArray(this.allowedSites) && this.allowedSites.length > 0) {
    this.site = this.allowedSites[0];
  }
  next();
});

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
vaccineSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('Vaccine', vaccineSchema);
