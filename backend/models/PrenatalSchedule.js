'use strict';
const mongoose = require('mongoose');

const prenatalScheduleSchema = new mongoose.Schema({
  patientId:           { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalPatient', required: true, unique: true },
  nextVisitDate:       { type: String, default: '' },
  targetVisitLabel:    { type: String, default: '' },
  scheduledVisitNotes: { type: String, default: '' },
}, { timestamps: true });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
prenatalScheduleSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('PrenatalSchedule', prenatalScheduleSchema);
