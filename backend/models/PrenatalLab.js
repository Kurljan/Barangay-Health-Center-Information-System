'use strict';
const mongoose = require('mongoose');

const prenatalLabSchema = new mongoose.Schema({
  patientId:     { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalPatient', required: true, index: true },
  testType:      {
    type: String,
    enum: ['cbcHgbHct', 'syphilis', 'hepatitisB', 'hiv', 'gestationalDiabetes'],
    required: true,
    trim: true,
  },
  screeningDate: { type: String, default: '' },
  result:        { type: String, default: '' },
  recordedById:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

prenatalLabSchema.virtual('testKey')
  .get(function () { return this.testType; })
  .set(function (v) { if (!this.testType && v) this.testType = v; });

prenatalLabSchema.virtual('dateScreened')
  .get(function () { return this.screeningDate; })
  .set(function (v) { if (!this.screeningDate && v) this.screeningDate = v; });

prenatalLabSchema.set('toJSON', { virtuals: true });
prenatalLabSchema.set('toObject', { virtuals: true });

prenatalLabSchema.index({ patientId: 1, testType: 1 }, { unique: true });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
prenatalLabSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('PrenatalLab', prenatalLabSchema);
