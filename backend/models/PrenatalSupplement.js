'use strict';
const mongoose = require('mongoose');

const prenatalSupplementSchema = new mongoose.Schema({
  patientId:    { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalPatient', required: true, index: true },
  category:     { type: String, enum: ['ironFolic', 'calcium', 'tetanus', 'postpartumIron'], required: true },
  label:        { type: String, default: '' },
  date:         { type: String, default: '' },
  tabletsGiven: { type: Number, default: 0 },
}, { timestamps: true });

prenatalSupplementSchema.index({ patientId: 1, category: 1, label: 1 });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
prenatalSupplementSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('PrenatalSupplement', prenatalSupplementSchema);
