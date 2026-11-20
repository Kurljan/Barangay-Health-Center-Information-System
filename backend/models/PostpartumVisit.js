'use strict';
const mongoose = require('mongoose');

const postpartumVisitSchema = new mongoose.Schema({
  patientId:    { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalPatient', required: true, index: true },
  deliveryId:   { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalDelivery', default: null },
  visitLabel:   { type: String, required: true, trim: true }, // e.g. 'Within 24 hours', 'Within 7 days'
  visitDate:    { type: String, default: '' },
  recordedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  remarks:      { type: String, default: '' },
}, { timestamps: true });

postpartumVisitSchema.virtual('label')
  .get(function () { return this.visitLabel; })
  .set(function (v) { if (!this.visitLabel && v) this.visitLabel = v; });

postpartumVisitSchema.virtual('date')
  .get(function () { return this.visitDate; })
  .set(function (v) { if (!this.visitDate && v) this.visitDate = v; });

postpartumVisitSchema.set('toJSON', { virtuals: true });
postpartumVisitSchema.set('toObject', { virtuals: true });

postpartumVisitSchema.index({ patientId: 1, visitLabel: 1 }, { unique: true });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
postpartumVisitSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('PostpartumVisit', postpartumVisitSchema);
