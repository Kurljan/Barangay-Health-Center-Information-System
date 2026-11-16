'use strict';
const express = require('express');
const reportsController = require('../controllers/reportsController');
const { protectRoute, requirePermission } = require('../middleware/auth');

const router = express.Router();
router.use(protectRoute);

router.get('/', requirePermission('canReadMedical'), reportsController.getReports);
// Allow larger body payloads (25MB) specifically for scanned image / PDF report uploads
router.post('/', requirePermission('canWriteMedical'), express.json({ limit: '25mb' }), reportsController.createReport);
router.delete('/:id', requirePermission('canWriteMedical'), reportsController.deleteReport);

module.exports = router;
