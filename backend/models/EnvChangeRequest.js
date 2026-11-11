'use strict';
const mongoose = require('mongoose');

const envChangeRequestSchema = new mongoose.Schema({
  adminId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  adminName: {
    type: String,
    required: true,
  },
  adminUsername: {
    type: String,
    required: true,
  },
  adminEmail: {
    type: String,
    required: true,
  },
  requestedChanges: {
    type: Object,
    required: true,
  },
  confirmationCode: {
    type: String,
    required: true,
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
  },
  approvedBy: {
    type: String,
  },
  approvedAt: {
    type: Date,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
}, { timestamps: true });

envChangeRequestSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86400 });

module.exports = mongoose.model('EnvChangeRequest', envChangeRequestSchema);

