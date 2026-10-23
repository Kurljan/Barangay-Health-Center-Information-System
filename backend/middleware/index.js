'use strict';

const { protectRoute, requireRole } = require('./auth');
const { createAuditLog, auditLog } = require('./audit');
const errorHandler = require('./errorHandler');

module.exports = {
  protectRoute,
  requireRole,
  createAuditLog,
  auditLog,
  errorHandler,
};
