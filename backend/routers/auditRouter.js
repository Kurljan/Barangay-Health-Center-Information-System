'use strict';
const express = require('express');
const auditController = require('../controllers/auditController');
const { protectRoute, requireRole } = require('../middleware/auth');

const router = express.Router();

// Audit log viewing and clearing is strictly Admin-only
router.use(protectRoute, requireRole('Admin'));

router.get('/', auditController.getAuditLogs);
router.delete('/clear', auditController.clearAuditLogs);

module.exports = router;
