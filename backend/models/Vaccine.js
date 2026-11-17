'use strict';
const mongoose = require('mongoose');

const vaccineSchema = new mongoose.Schema({
  name:        { type: String, required: true, unique: true, trim: true },
  code:        { type: String, trim: true, default: '' },
  description: { type: String, default: '' },
  route:       { type: String, default: '' },   // e.g. 'Intradermal (ID)', 'Intramuscular (IM)', 'Oral (PO)', 'Subcutaneous (SC)'
  site:        { type: String, default: '' },   // e.g. 'Right Deltoid', 'Left Anterolateral Thigh', 'Mouth'
  dosage:      { type: String, default: '' },   // e.g. '0.05 mL', '0.5 mL', '2 drops'
  aliases:     [{ type: String, trim: true }],  // legacy or alternate codes e.g. ['dpt', 'penta']
  isActive:    { type: Boolean, default: true },
  doses: [{
    dose:           Number,
    dayOffset:      Number,
    label:          String,
    recommendedAge: String
  }]
}, { timestamps: true });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
vaccineSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('Vaccine', vaccineSchema);
