'use strict';
const mongoose = require('mongoose');

const immunizationRecordSchema = new mongoose.Schema({
  childId:        { type: mongoose.Schema.Types.ObjectId, ref: 'Child', required: true, index: true },
  vaccineId:      { type: String, required: true },
  vaccineRef:     { type: mongoose.Schema.Types.ObjectId, ref: 'Vaccine', default: null },
  administeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  legacySubId:    { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
  dose:           { type: Number, required: true },
  date:           { type: String, default: '' },
  status:         { type: String, enum: ['Scheduled', 'Given'], default: 'Given' },
  givenBy:        { type: String, default: '' },
  lotNumber:      { type: String, default: '' },
  site:           { type: String, default: '' },
  remarks:        { type: String, default: '' },
  scheduledTime:  { type: String, default: '' },
  venue:          { type: String, default: '' },
}, { timestamps: true });

immunizationRecordSchema.index({ childId: 1, vaccineId: 1, dose: 1 });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
immunizationRecordSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('ImmunizationRecord', immunizationRecordSchema);
