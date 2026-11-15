'use strict';
const AuditLog = require('../models/AuditLog');

/*
  --createAuditLog — Helper to manually log an action.
  --Called directly in route handlers for fine-grained control.
  --Non-blocking background write so audit logging never slows down user API responses.
 */
const createAuditLog = ({ userId, username, role, action, target, details }) => {
  return AuditLog.create({ userId, username, role, action, target, details }).catch(err => {
    // Audit failures should never crash or block the main request
    console.error('Audit log error:', err.message);
  });
};

/*
 uditLog — Express middleware factory.
 * Usage: router.post('/...', protectRoute, auditLog('create', 'User'), handler)
 *
 * The action and target are static strings; you can also call createAuditLog()
 * directly inside route handlers when you need dynamic targets.
 */
const auditLog = (action, target) => {
  return (req, res, next) => {
    // Run after the response is sent (non-blocking)
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 300 && req.user) {
        createAuditLog({
          userId:   req.user._id,
          username: req.user.username,
          role:     req.user.role,
          action,
          target,
          details: `${req.method} ${req.originalUrl}`,
        });
      }
      return originalJson(body);
    };
    next();
  };
};

module.exports = { auditLog, createAuditLog };
