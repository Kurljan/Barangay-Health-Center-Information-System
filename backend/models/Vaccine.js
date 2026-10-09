'use strict';
const mongoose = require('mongoose');

const vaccineSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true },
  description: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
  doses: [{
    dose: Number,
    dayOffset: Number,
    label: String
  }]
}, { timestamps: true });

module.exports = mongoose.model('Vaccine', vaccineSchema);
