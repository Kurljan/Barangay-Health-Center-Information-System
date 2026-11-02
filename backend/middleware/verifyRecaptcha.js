'use strict';
const https = require('https');
const querystring = require('querystring');
const { getActiveConfig } = require('../utils/configHelper');

/**
 * Verify a reCAPTCHA response token against Google's verification API.
 * Uses native https.request with a 6-second timeout.
 *
 * @param {string} token - The response token submitted by the client
 * @param {string} secretKey - The secret key for the reCAPTCHA site
 * @param {string} [remoteip] - The optional client IP address
 * @returns {Promise<{ success: boolean, 'error-codes'?: string[], [key: string]: any }>}
 */
function verifyRecaptchaToken(token, secretKey, remoteip = '') {
  return new Promise((resolve, reject) => {
    if (!token) {
      return resolve({ success: false, 'error-codes': ['missing-input-response'] });
    }
    if (!secretKey) {
      return resolve({ success: false, 'error-codes': ['missing-input-secret'] });
    }

    const postData = querystring.stringify({
      secret: secretKey,
      response: token,
      ...(remoteip ? { remoteip } : {})
    });

    const options = {
      hostname: 'www.google.com',
      port: 443,
      path: '/recaptcha/api/siteverify',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData)
      },
      timeout: 6000
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve(parsed);
        } catch (err) {
          reject(new Error('Invalid JSON received from Google reCAPTCHA API: ' + err.message));
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Google reCAPTCHA verification timed out'));
    });

    req.on('error', (err) => {
      reject(err);
    });

    req.write(postData);
    req.end();
  });
}

/**
 * Express middleware to conditionally enforce reCAPTCHA verification.
 * If reCAPTCHA is not configured or disabled in settings / .env, this passes through cleanly.
 * If enabled, requires `recaptchaToken` in req.body and verifies it.
 */
async function requireRecaptchaIfEnabled(req, res, next) {
  try {
    const config = await getActiveConfig();
    const recaptcha = config.reCaptcha;

    // If reCAPTCHA is disabled or keys are missing, bypass cleanly
    if (!recaptcha || !recaptcha.enabled) {
      return next();
    }

    const token = req.body && (req.body.recaptchaToken || req.body['g-recaptcha-response']);
    if (!token) {
      return res.status(400).json({
        error: 'Please complete the "I\'m not a robot" verification challenge before proceeding.'
      });
    }

    const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const result = await verifyRecaptchaToken(token, recaptcha.secretKey, clientIp);

    if (result && result.success) {
      return next();
    }

    const errorCodes = Array.isArray(result['error-codes']) ? result['error-codes'].join(', ') : 'Verification rejected';
    console.warn(`[reCAPTCHA] Failed verification for IP ${clientIp}: ${errorCodes}`);

    return res.status(400).json({
      error: 'reCAPTCHA verification failed. Please check the challenge box again.',
      details: result['error-codes'] || []
    });
  } catch (err) {
    console.error('[reCAPTCHA] Middleware error:', err.message);
    // In case Google is unreachable, return a 503 / 400 error rather than crashing
    return res.status(503).json({
      error: 'Security challenge service temporarily unavailable. Please try again in a moment.'
    });
  }
}

module.exports = {
  verifyRecaptchaToken,
  requireRecaptchaIfEnabled
};

