'use strict';
const mongoose = require('mongoose');

const immunizationRecordSchema = new mongoose.Schema({
  childId:          { type: mongoose.Schema.Types.ObjectId, ref: 'Child', default: null, index: true },
  patientId:        { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalPatient', default: null, index: true },
  vaccineId:        { type: mongoose.Schema.Types.ObjectId, ref: 'Vaccine', required: true, index: true },
  doseNumber:       { type: Number, required: true },
  status:           { type: String, enum: ['Scheduled', 'Given', 'Overdue', 'Missed'], default: 'Given' },
  scheduledDate:    { type: String, default: '' },
  scheduledTime:    { type: String, default: '' },
  venue:            { type: String, default: '' },
  dateGiven:        { type: String, default: '' },
  lotNumber:        { type: String, default: '' },
  site:             { type: String, default: '' },
  administeredById: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  remarks:          { type: String, default: '' },
  legacySubId:      { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
}, { timestamps: true });

immunizationRecordSchema.pre('validate', function (next) {
  if (!this.childId && !this.patientId) {
    return next(new Error('ImmunizationRecord requires either childId or patientId.'));
  }
  next();
});

immunizationRecordSchema.virtual('dose')
  .get(function () { return this.doseNumber; })
  .set(function (v) { if (this.doseNumber == null && v != null) this.doseNumber = Number(v); });

immunizationRecordSchema.virtual('date')
  .get(function () {
    return this.status === 'Scheduled'
      ? (this.scheduledDate || this.dateGiven || '')
      : (this.dateGiven || this.scheduledDate || '');
  });

immunizationRecordSchema.virtual('vaccineRef')
  .get(function () { return this.vaccineId; });

immunizationRecordSchema.virtual('administeredBy')
  .get(function () { return this.administeredById; })
  .set(function (v) { if (!this.administeredById && v) this.administeredById = v; });

immunizationRecordSchema.set('toJSON', { virtuals: true });
immunizationRecordSchema.set('toObject', { virtuals: true });

immunizationRecordSchema.index({ childId: 1, vaccineId: 1, doseNumber: 1 });
immunizationRecordSchema.index({ patientId: 1, vaccineId: 1, doseNumber: 1 });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
immunizationRecordSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('ImmunizationRecord', immunizationRecordSchema);
