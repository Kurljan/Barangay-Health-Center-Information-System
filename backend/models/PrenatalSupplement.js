'use strict';
const mongoose = require('mongoose');

const prenatalSupplementSchema = new mongoose.Schema({
  patientId:      { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalPatient', required: true, index: true },
  visitId:        { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalVisit', default: null },
  supplementType: {
    type: String,
    enum: [
      'ironFolicAcid',
      'calciumCarbonate',
      'postpartumIronFolicAcid',
      'iodineCapsule',
      'dewormingTablet',
      'vitaminA',
      'givenIron',
    ],
    required: true,
  },
  dateGiven:      { type: String, default: '' },
  quantity:       { type: Number, default: 0 },
  visitLabel:     { type: String, default: '' },
  givenById:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

prenatalSupplementSchema.virtual('category')
  .get(function () { return this.supplementType; })
  .set(function (v) { if (!this.supplementType && v) this.supplementType = v; });

prenatalSupplementSchema.virtual('label')
  .get(function () { return this.visitLabel; })
  .set(function (v) { if (!this.visitLabel && v) this.visitLabel = v; });

prenatalSupplementSchema.virtual('date')
  .get(function () { return this.dateGiven; })
  .set(function (v) { if (!this.dateGiven && v) this.dateGiven = v; });

prenatalSupplementSchema.virtual('tabletsGiven')
  .get(function () { return this.quantity; })
  .set(function (v) { if (!this.quantity && v != null) this.quantity = Number(v); });

prenatalSupplementSchema.set('toJSON', { virtuals: true });
prenatalSupplementSchema.set('toObject', { virtuals: true });

prenatalSupplementSchema.index({ patientId: 1, supplementType: 1, visitLabel: 1 });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
prenatalSupplementSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('PrenatalSupplement', prenatalSupplementSchema);
