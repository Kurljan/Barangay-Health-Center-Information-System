'use strict';
const express = require('express');
const auditController = require('../controllers/auditController');
const { protectRoute, requirePermission } = require('../middleware/auth');

const router = express.Router();
router.use(protectRoute);

// Any authenticated health staff can view their own dedicated activity log or submit manual audit events
router.get('/me', auditController.getMyActivityLogs);
router.post('/', auditController.createManualAuditLog);

// Audit log viewing and clearing is strictly system-admin only
router.get('/', requirePermission('canManageSystem'), auditController.getAuditLogs);
router.delete('/clear', requirePermission('canManageSystem'), auditController.clearAuditLogs);

module.exports = router;
