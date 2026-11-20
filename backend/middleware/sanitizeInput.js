'use strict';

const SKIP_SANITIZE_KEYS = new Set([
  'password',
  'newPassword',
  'currentPassword',
  'passwordHash',
  'photo',
  'facilityLogo',
  'fileData',
]);

function stripHtmlTags(str) {
  return String(str)
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .trim();
}

function sanitizeValue(val, key = '') {
  if (val === null || val === undefined) return val;
  if (SKIP_SANITIZE_KEYS.has(key)) return val;

  if (typeof val === 'string') {
    if (val.startsWith('data:image/') || val.startsWith('data:application/pdf')) {
      return val;
    }
    return stripHtmlTags(val);
  }

  if (Array.isArray(val)) {
    return val.map((item) => sanitizeValue(item, key));
  }

  if (typeof val === 'object') {
    const cleaned = {};
    for (const [k, v] of Object.entries(val)) {
      cleaned[k] = sanitizeValue(v, k);
    }
    return cleaned;
  }

  return val;
}

/**
 * Express middleware to strip HTML/XSS tags from incoming request payloads
 * (req.body, req.query, req.params) so raw HTML like "<u>ET-TEST</u>" is never stored.
 */
function sanitizeInput(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeValue(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeValue(req.params);
  }
  next();
}

module.exports = sanitizeInput;
module.exports.stripHtmlTags = stripHtmlTags;
module.exports.sanitizeValue = sanitizeValue;
