'use strict';
const mongoose = require('mongoose');

const prenatalLabSchema = new mongoose.Schema({
  patientId:    { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalPatient', required: true, index: true },
  testKey:      { type: String, required: true, trim: true }, // e.g. 'syphilis', 'hepB', 'hiv', 'gdm', 'cbc'
  testName:     { type: String, default: '' },
  dateScreened: { type: String, default: '' },
  result:       { type: String, default: '' },
}, { timestamps: true });

prenatalLabSchema.index({ patientId: 1, testKey: 1 }, { unique: true });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
prenatalLabSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('PrenatalLab', prenatalLabSchema);
