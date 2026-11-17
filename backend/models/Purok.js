'use strict';
const mongoose = require('mongoose');

const purokSchema = new mongoose.Schema({
  code:     { type: String, required: true, unique: true, trim: true, uppercase: true },
  name:     { type: String, required: true, trim: true },
  barangay: { type: String, default: 'Kibalabag', trim: true },
  aliases:  [{ type: String, trim: true }],
}, { timestamps: true });

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
purokSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('Purok', purokSchema);
