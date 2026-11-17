'use strict';
const mongoose = require('mongoose');

const prenatalObstetricSchema = new mongoose.Schema({
  patientId:                { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalPatient', required: true, unique: true },
  lmp:                      { type: String, default: '' },
  edc:                      { type: String, default: '' },
  gravida:                  { type: Number, default: 1 },
  para:                     { type: Number, default: 0 },
  nutritionalAssessmentBMI: { type: String, enum: ['Low <18.5', 'Normal 18.5-22.9', 'High ≥23.0', ''], default: '' },
  status:                   { type: String, enum: ['Active', 'High-Risk', 'Delivered', 'Archived'], default: 'Active' },
  highRisk:                 { type: Boolean, default: false },
  highRiskNote:             { type: String, default: '' },
  remarks:                  { type: String, default: '' },
}, { timestamps: true });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
prenatalObstetricSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('PrenatalObstetric', prenatalObstetricSchema);
