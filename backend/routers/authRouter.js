'use strict';
const express = require('express');
const authController = require('../controllers/authController');
const { protectRoute, requireRole } = require('../middleware/auth');
const { authLimiter, otpSendLimiter, otpVerifyLimiter } = require('../middleware/rateLimiter');
const { requireRecaptchaIfEnabled } = require('../middleware/verifyRecaptcha');

const router = express.Router();

// ── Authentication Routes ──
router.post('/register', protectRoute, requireRole('Admin'), authController.register); // Strictly Admin only
router.post('/login', authLimiter, requireRecaptchaIfEnabled, authController.login);
router.post('/google-login', authLimiter, authController.googleLogin);
router.post('/google-exchange', protectRoute, authController.googleExchange);
router.get('/google-config', authController.getGoogleConfig);

// First-time Login Verification Routes (Rate Limited)
router.post('/first-login/send-otp', otpSendLimiter, authController.sendFirstLoginOtp);
router.post('/first-login/verify-otp', otpVerifyLimiter, authController.verifyFirstLoginOtp);
router.post('/first-login/verify-google', authLimiter, authController.verifyFirstLoginGoogle);

// Forgot Password via Gmail OTP Routes (Self-Service Public, Rate Limited)
router.post('/forgot-password-otp/send', otpSendLimiter, authController.sendForgotPasswordOtp);
router.post('/forgot-password-otp/verify-otp', otpVerifyLimiter, authController.verifyForgotPasswordOtp);  // Step 2a: verify OTP only
router.post('/forgot-password-otp/do-reset', otpVerifyLimiter, authController.doResetPassword);             // Step 2b: set new password
router.post('/forgot-password-otp/verify-reset', otpVerifyLimiter, authController.verifyResetPasswordOtp); // legacy: OTP+reset in one step

// Legacy URL Token Reset Routes
router.get('/validate-reset-token', authController.validateResetToken);
router.post('/reset-via-token', otpVerifyLimiter, authController.resetViaToken);

// ── Protected Auth Routes (Require Valid JWT Session) ──
router.post('/logout', protectRoute, authController.logout);
router.get('/me', protectRoute, authController.getMe);
router.put('/update-profile', protectRoute, authController.updateProfile);
router.put('/change-username', protectRoute, authController.changeUsername);
router.put('/change-email', protectRoute, authController.changeEmail);
router.put('/change-password', protectRoute, authController.changePassword);
router.put('/force-change-password', protectRoute, authController.forceChangePassword);
router.put('/upload-photo', protectRoute, authController.uploadPhoto);
router.delete('/remove-photo', protectRoute, authController.removePhoto);
router.post('/forgot-password', protectRoute, authController.forgotPassword);

module.exports = router;
