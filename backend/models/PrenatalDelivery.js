'use strict';
const mongoose = require('mongoose');

const prenatalDeliverySchema = new mongoose.Schema({
  patientId:      { type: mongoose.Schema.Types.ObjectId, ref: 'PrenatalPatient', required: true, unique: true },
  dateTerminated: { type: String, default: '' },
  outcome:        { type: String, enum: ['Full Term', 'Pre-term', 'Fetal Death', 'Miscarriage', 'Abortion/Miscarriage', ''], default: '' },
  sex:            { type: String, enum: ['Male', 'Female', ''], default: '' },
  deliveryType:   { type: String, enum: ['Caesarian Section', 'Vaginal Delivery', ''], default: '' },
  birthWeight:    { type: String, enum: ['Low <2,500g', 'Normal ≥2,500g', 'Unknown', ''], default: '' },
  deliveryDate:   { type: String, default: '' },
  deliveryTime:   { type: String, default: '' },
  postpartumCheckups: [{
    label: { type: String, default: '' },
    date:  { type: String, default: '' },
  }],
}, { timestamps: true });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
prenatalDeliverySchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('PrenatalDelivery', prenatalDeliverySchema);
