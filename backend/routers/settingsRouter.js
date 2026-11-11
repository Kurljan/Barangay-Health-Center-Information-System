'use strict';
const express = require('express');
const settingsController = require('../controllers/settingsController');
const { protectRoute, requireRole, optionalAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', optionalAuth, settingsController.getSettings);
router.put('/', protectRoute, requireRole('Admin'), settingsController.updateSettings);
router.post('/request-env-otp', protectRoute, requireRole('Admin'), settingsController.requestEnvOtp);
router.post('/confirm-env-request', protectRoute, requireRole('Admin'), settingsController.confirmEnvRequest);
router.get('/pending-env-request', protectRoute, requireRole('Admin'), settingsController.checkPendingEnvRequest);
router.get('/direct-approve-env', settingsController.directApproveEnvLink);
router.post('/test-email', protectRoute, requireRole('Admin'), settingsController.testEmailConfig);
router.post('/test-sms', protectRoute, requireRole('Admin'), settingsController.testSmsConfig);
router.post('/test-google-calendar', protectRoute, requireRole('Admin'), settingsController.testGoogleCalendarConfig);
router.post('/google-calendar/token', protectRoute, settingsController.saveGoogleCalendarToken);
router.post('/google-calendar/sync', protectRoute, settingsController.syncGoogleCalendarEvent);
router.post('/restore-env', protectRoute, requireRole('Admin'), settingsController.restoreDefaultEnv);

module.exports = router;
