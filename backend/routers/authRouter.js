'use strict';
const express = require('express');
const authController = require('../controllers/authController');
const { protectRoute } = require('../middleware/auth');

const router = express.Router();

// ── Public Auth Routes ──
router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/google-login', authController.googleLogin);
router.get('/google-config', authController.getGoogleConfig);

// First-time Login Verification Routes
router.post('/first-login/send-otp', authController.sendFirstLoginOtp);
router.post('/first-login/verify-otp', authController.verifyFirstLoginOtp);
router.post('/first-login/verify-google', authController.verifyFirstLoginGoogle);

// Forgot Password via Gmail OTP Routes (Self-Service Public)
router.post('/forgot-password-otp/send', authController.sendForgotPasswordOtp);
router.post('/forgot-password-otp/verify-otp', authController.verifyForgotPasswordOtp);  // Step 2a: verify OTP only
router.post('/forgot-password-otp/do-reset', authController.doResetPassword);             // Step 2b: set new password
router.post('/forgot-password-otp/verify-reset', authController.verifyResetPasswordOtp); // legacy: OTP+reset in one step

// Legacy URL Token Reset Routes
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
