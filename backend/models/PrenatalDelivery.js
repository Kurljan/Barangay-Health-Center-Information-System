'use strict';
const mongoose = require('mongoose');

const prenatalDeliverySchema = new mongoose.Schema({
  patientId:           { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalPatient', required: true, unique: true },
  childId:             { type: mongoose.Schema.Types.ObjectId, ref: 'Child', default: null },
  deliveryDateTime:    { type: String, default: '' },
  outcome:             { type: String, enum: ['Full Term', 'Pre-term', 'Fetal Death', 'Miscarriage', 'Abortion/Miscarriage', ''], default: '' },
  deliveryType:        { type: String, enum: ['Caesarian Section', 'Vaginal Delivery', ''], default: '' },
  birthWeightCategory: { type: String, enum: ['Low <2,500g', 'Normal ≥2,500g', 'Unknown', ''], default: '' },
  newbornSex:          { type: String, enum: ['Male', 'Female', ''], default: '' },
}, { timestamps: true });

prenatalDeliverySchema.virtual('deliveryDate')
  .get(function () {
    return this.deliveryDateTime ? String(this.deliveryDateTime).split(/[T\s]/)[0] : '';
  });

prenatalDeliverySchema.virtual('dateTerminated')
  .get(function () {
    return this.deliveryDateTime ? String(this.deliveryDateTime).split(/[T\s]/)[0] : '';
  });

prenatalDeliverySchema.virtual('deliveryTime')
  .get(function () {
    if (!this.deliveryDateTime) return '';
    const parts = String(this.deliveryDateTime).split(/[T\s]/);
    return parts[1] ? parts[1].slice(0, 5) : '';
  });

prenatalDeliverySchema.virtual('birthWeight')
  .get(function () { return this.birthWeightCategory; })
  .set(function (v) { if (!this.birthWeightCategory && v) this.birthWeightCategory = v; });

prenatalDeliverySchema.virtual('sex')
  .get(function () { return this.newbornSex; })
  .set(function (v) { if (!this.newbornSex && v) this.newbornSex = v; });

prenatalDeliverySchema.set('toJSON', { virtuals: true });
prenatalDeliverySchema.set('toObject', { virtuals: true });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
prenatalDeliverySchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('PrenatalDelivery', prenatalDeliverySchema);
