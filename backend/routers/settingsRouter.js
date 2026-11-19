'use strict';
const express = require('express');
const settingsController = require('../controllers/settingsController');
const { protectRoute, requireRole, requirePermission, optionalAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', optionalAuth, settingsController.getSettings);
router.post('/verify-api-pin', protectRoute, requirePermission('canManageSystem'), settingsController.verifyApiPin);
router.put('/', protectRoute, requirePermission('canManageSystem'), settingsController.updateSettings);
router.post('/request-env-otp', protectRoute, requirePermission('canManageSystem'), settingsController.requestEnvOtp);
router.post('/confirm-env-request', protectRoute, requirePermission('canManageSystem'), settingsController.confirmEnvRequest);
router.get('/pending-env-request', protectRoute, requirePermission('canManageSystem'), settingsController.checkPendingEnvRequest);
router.get('/direct-approve-env', settingsController.directApproveEnvLink);
router.post('/test-email', protectRoute, requirePermission('canManageSystem'), settingsController.testEmailConfig);
router.post('/test-sms', protectRoute, requirePermission('canManageSystem'), settingsController.testSmsConfig);
router.post('/test-google-calendar', protectRoute, requirePermission('canManageSystem'), settingsController.testGoogleCalendarConfig);
router.post('/google-calendar/token', protectRoute, requireRole('Admin', 'Midwife'), settingsController.saveGoogleCalendarToken);
router.post('/google-calendar/sync', protectRoute, requireRole('Admin', 'Midwife'), settingsController.syncGoogleCalendarEvent);
router.post('/test-google-drive', protectRoute, requirePermission('canManageSystem'), settingsController.testGoogleDriveConfig);
router.post('/backup-to-drive', protectRoute, requireRole('Admin', 'Midwife'), settingsController.backupDatabaseToDriveAction);
router.post('/google-drive/token', protectRoute, requireRole('Admin', 'Midwife'), settingsController.saveGoogleDriveToken);
router.post('/cleanup-google-tests', protectRoute, requireRole('Admin', 'Midwife'), settingsController.cleanupGoogleTests);
router.post('/assign-kibalabag-addresses', protectRoute, requireRole('Admin', 'Midwife'), settingsController.assignKibalabagAddresses);
router.post('/restore-env', protectRoute, requirePermission('canManageSystem'), settingsController.restoreDefaultEnv);

module.exports = router;
