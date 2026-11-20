'use strict';
const mongoose = require('mongoose');

const prenatalVisitSchema = new mongoose.Schema({
  patientId:           { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalPatient', required: true, index: true },
  recordedById:        { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  legacySubId:         { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
  date:                { type: String, required: true },
  trimester:           { type: String, default: '1st' },
  aogWeeks:            { type: Number, default: null },
  bpSystolic:          { type: Number, default: null },
  bpDiastolic:         { type: Number, default: null },
  weightKg:            { type: Number, default: null },
  fundicHeightCm:      { type: Number, default: null },
  fetalHeartTone:      { type: Number, default: null },
  presentation:        { type: String, default: 'Cephalic' },
  dangerSigns:         { type: String, default: 'None' },
  findings:            { type: String, default: '' },
  nextVisitDate:       { type: String, default: '' },
  targetVisitLabel:    { type: String, default: '' },
  scheduledVisitNotes: { type: String, default: '' },
}, { timestamps: true });

// Formatted BP virtual ("120/80") with parser setter for bpSystolic / bpDiastolic
prenatalVisitSchema.virtual('bp')
  .get(function () {
    if (this.bpSystolic != null && this.bpDiastolic != null) {
      return `${this.bpSystolic}/${this.bpDiastolic}`;
    }
    return '';
  })
  .set(function (val) {
    const m = String(val || '').trim().match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
    if (m) {
      this.bpSystolic = Number(m[1]);
      this.bpDiastolic = Number(m[2]);
    }
  });

// Backward-compatible virtual aliases for legacy field names
prenatalVisitSchema.virtual('aog')
  .get(function () { return this.aogWeeks; })
  .set(function (v) { if (this.aogWeeks == null && v != null && v !== '') this.aogWeeks = Number(v); });

prenatalVisitSchema.virtual('weight')
  .get(function () { return this.weightKg; })
  .set(function (v) { if (this.weightKg == null && v != null && v !== '') this.weightKg = Number(v); });

prenatalVisitSchema.virtual('fundalHeight')
  .get(function () { return this.fundicHeightCm; })
  .set(function (v) { if (this.fundicHeightCm == null && v != null && v !== '') this.fundicHeightCm = Number(v); });

prenatalVisitSchema.virtual('fhr')
  .get(function () { return this.fetalHeartTone; })
  .set(function (v) { if (this.fetalHeartTone == null && v != null && v !== '') this.fetalHeartTone = Number(v); });

prenatalVisitSchema.virtual('remarks')
  .get(function () { return this.findings; })
  .set(function (v) { if (!this.findings && v) this.findings = String(v); });

prenatalVisitSchema.virtual('attendedBy')
  .get(function () { return this.recordedById; })
  .set(function (v) { if (!this.recordedById && v) this.recordedById = v; });

prenatalVisitSchema.set('toJSON', { virtuals: true });
prenatalVisitSchema.set('toObject', { virtuals: true });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
prenatalVisitSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('PrenatalVisit', prenatalVisitSchema);
