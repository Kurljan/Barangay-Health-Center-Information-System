'use strict';

const { protectRoute, requireRole, optionalAuth } = require('./auth');
const { createAuditLog, auditLog } = require('./audit');
const errorHandler = require('./errorHandler');
const securityHeaders = require('./securityHeaders');
const sanitizeInput = require('./sanitizeInput');
const { authLimiter, otpSendLimiter, otpVerifyLimiter, createRateLimiter } = require('./rateLimiter');

module.exports = {
  protectRoute,
  requireRole,
  optionalAuth,
  createAuditLog,
  auditLog,
  errorHandler,
  securityHeaders,
  sanitizeInput,
  authLimiter,
  otpSendLimiter,
  otpVerifyLimiter,
  createRateLimiter,
};
