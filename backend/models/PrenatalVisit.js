'use strict';
const mongoose = require('mongoose');

const prenatalVisitSchema = new mongoose.Schema({
  patientId:           { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalPatient', required: true, index: true },
  attendedBy:          { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  legacySubId:         { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
  date:                { type: String, required: true },
  trimester:           { type: String, default: '1st' },
  aog:                 { type: Number },
  aogWeeks:            { type: Number },
  bp:                  { type: String, default: '' },
  weight:              { type: Number },
  weightKg:            { type: Number },
  fundalHeight:        { type: Number },
  fundicHeightCm:      { type: Number },
  fhr:                 { type: Number },
  fetalHeartTone:      { type: Number },
  presentation:        { type: String, default: 'Cephalic' },
  givenBy:             { type: String, default: '' },
  dangerSigns:         { type: String, default: 'None' },
  remarks:             { type: String, default: '' },
  findings:            { type: String, default: '' },
  ironFolicTablets:    { type: Number, default: 0 },
  calciumTablets:      { type: Number, default: 0 },
  iodineGiven:         { type: Boolean, default: false },
  dewormingGiven:      { type: Boolean, default: false },
  tetanusDose:         { type: String, default: '' },
  nextVisitDate:       { type: String, default: '' },
  targetVisitLabel:    { type: String, default: '' },
  scheduledVisitNotes: { type: String, default: '' },
}, { timestamps: true, strict: false });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
prenatalVisitSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('PrenatalVisit', prenatalVisitSchema);
