'use strict';
const express = require('express');
const settingsController = require('../controllers/settingsController');
const { protectRoute, requireRole, optionalAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', optionalAuth, settingsController.getSettings);
router.put('/', protectRoute, requireRole('Admin'), settingsController.updateSettings);
router.post('/test-email', protectRoute, requireRole('Admin'), settingsController.testEmailConfig);
router.post('/restore-env', protectRoute, requireRole('Admin'), settingsController.restoreDefaultEnv);

module.exports = router;
