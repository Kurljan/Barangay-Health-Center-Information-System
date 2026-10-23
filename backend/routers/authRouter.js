'use strict';
const express = require('express');
const authController = require('../controllers/authController');
const { protectRoute } = require('../middleware/auth');

const router = express.Router();

// ── Public Auth Routes ──
router.post('/login', authController.login);
router.post('/google-login', authController.googleLogin);
router.get('/google-config', authController.getGoogleConfig);
router.get('/validate-reset-token', authController.validateResetToken);
router.post('/reset-via-token', authController.resetViaToken);

// ── Protected Auth Routes (Require Valid JWT Session) ──
router.post('/logout', protectRoute, authController.logout);
router.get('/me', protectRoute, authController.getMe);
router.put('/change-username', protectRoute, authController.changeUsername);
router.put('/change-email', protectRoute, authController.changeEmail);
router.put('/change-password', protectRoute, authController.changePassword);
router.put('/force-change-password', protectRoute, authController.forceChangePassword);
router.put('/upload-photo', protectRoute, authController.uploadPhoto);
router.delete('/remove-photo', protectRoute, authController.removePhoto);
router.post('/forgot-password', protectRoute, authController.forgotPassword);

module.exports = router;
