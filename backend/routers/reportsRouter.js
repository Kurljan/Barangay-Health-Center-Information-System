'use strict';
const express = require('express');
const reportsController = require('../controllers/reportsController');
const { protectRoute, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(protectRoute);

router.get('/', reportsController.getReports);
// Allow larger body payloads (25MB) specifically for scanned image / PDF report uploads
router.post('/', requireRole('Midwife', 'Admin'), express.json({ limit: '25mb' }), reportsController.createReport);
router.delete('/:id', requireRole('Midwife', 'Admin'), reportsController.deleteReport);

module.exports = router;
