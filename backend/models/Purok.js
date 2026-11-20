'use strict';
const mongoose = require('mongoose');

const purokSchema = new mongoose.Schema({
  name:     { type: String, required: true, unique: true, trim: true },
  barangay: { type: String, default: 'Kibalabag', trim: true },
  isActive: { type: Boolean, default: true },
  code:     { type: String, trim: true, uppercase: true },
  aliases:  [{ type: String, trim: true }],
}, { timestamps: true });

purokSchema.pre('validate', function(next) {
  if (!this.code && this.name) {
    this.code = String(this.name).toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  next();
});

const { timestampConcurrencyPlugin } = require('../utils/timestampConcurrency');
purokSchema.plugin(timestampConcurrencyPlugin);

module.exports = mongoose.model('Purok', purokSchema);
