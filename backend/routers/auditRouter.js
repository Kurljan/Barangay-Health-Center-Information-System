'use strict';
const express = require('express');
const auditController = require('../controllers/auditController');
const { protectRoute, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(protectRoute);

// Any authenticated health staff can submit client-side audit events (views, exports)
router.post('/', auditController.createManualAuditLog);

// Audit log viewing and clearing is strictly Admin-only
router.get('/', requireRole('Admin'), auditController.getAuditLogs);
router.delete('/clear', requireRole('Admin'), auditController.clearAuditLogs);

module.exports = router;
